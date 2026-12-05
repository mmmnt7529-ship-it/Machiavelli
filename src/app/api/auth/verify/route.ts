import { z } from "zod";
import { LEGAL_VERSION } from "@/lib/compliance";
import { appDb } from "@/lib/server/appdb";
import { currentUser, hashToken, signInEmail } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/**
 * Completes sign-in. A POST (from the /signin page button), never a GET: mail
 * scanners open links in emails and would otherwise burn the one-time token.
 */
export async function POST(req: Request) {
  const p = z.object({ token: z.string().min(20).max(100) }).safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: "invalid" }, { status: 400 });
  const db = await appDb();
  const { rows } = await db.query<{ email: string; user_id: string | null }>(
    `UPDATE login_tokens SET used_at = now()
      WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
      RETURNING email, user_id`,
    [hashToken(p.data.token)],
  );
  const t = rows[0];
  if (!t) return Response.json({ error: "expired" }, { status: 410 });
  // Prefer the anonymous account in this browser; else the one that asked for the link.
  const here = await currentUser();
  const anon = here && !here.email ? here.id : here ? null : t.user_id;
  const user = await signInEmail(t.email, anon);
  // The sign-in form states that continuing accepts the terms and privacy policy.
  for (const kind of ["terms", "privacy"]) {
    await db.query(
      `INSERT INTO consents (user_id, kind, granted, version) VALUES ($1, $2, true, $3)
       ON CONFLICT (user_id, kind) DO UPDATE SET granted = true, version = EXCLUDED.version, at = now()`,
      [user.id, kind, LEGAL_VERSION],
    );
  }
  return Response.json({ ok: true, email: user.email });
}
