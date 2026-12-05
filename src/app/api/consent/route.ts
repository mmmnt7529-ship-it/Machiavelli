import { z } from "zod";
import { appDb } from "@/lib/server/appdb";
import { ensureUser } from "@/lib/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ ads: z.boolean(), version: z.string().max(20) });

/** Records the cookie choice (Egypt PDPL / Saudi PDPL: what, which text version, when). */
export async function POST(req: Request) {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: "bad_request" }, { status: 400 });
  const user = await ensureUser();
  const db = await appDb();
  for (const [kind, granted] of [["marketing", p.data.ads], ["analytics_cookies", false]] as const) {
    await db.query(
      `INSERT INTO consents (user_id, kind, granted, version) VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, kind) DO UPDATE SET granted = EXCLUDED.granted, version = EXCLUDED.version, at = now()`,
      [user.id, kind, granted, p.data.version],
    );
  }
  return Response.json({ ok: true });
}
