import { z } from "zod";
import { cookies } from "next/headers";
import { appDb } from "@/lib/server/appdb";
import { mailConfigured, mailHtml, sendMail } from "@/lib/server/mail";
import { currentUser, ensureUser, hashToken, newToken } from "@/lib/server/session";
import { appOrigin, safeNext } from "@/lib/server/urls";

export const dynamic = "force-dynamic";

const Body = z.object({ email: z.string().trim().toLowerCase().email().max(200), next: z.string().optional() });
const LINK_MINUTES = 20;

/** Sends a one-time sign-in link. No passwords. */
export async function POST(req: Request) {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: "bad_email" }, { status: 400 });
  const { email } = p.data;
  const db = await appDb();

  // At most 3 links per address per 15 minutes.
  const recent = await db.query<{ n: string }>(
    `SELECT count(*)::text AS n FROM login_tokens WHERE email = $1 AND expires_at > now() + make_interval(mins => $2)`,
    [email, LINK_MINUTES - 15],
  );
  if (Number(recent.rows[0]?.n ?? 0) >= 3) return Response.json({ error: "too_many" }, { status: 429 });

  // Remember who asked, so their anonymous data (requests, consents) follows them in.
  const asker = (await currentUser()) ?? (await ensureUser());
  const token = newToken();
  await db.query(
    `INSERT INTO login_tokens (token_hash, email, user_id, expires_at) VALUES ($1, $2, $3, now() + make_interval(mins => $4))`,
    [hashToken(token), email, asker.id, LINK_MINUTES],
  );

  const en = (await cookies()).get("locale")?.value === "en";
  const next = safeNext(p.data.next);
  const link = `${appOrigin(req)}${en ? "/en" : ""}/signin?token=${encodeURIComponent(token)}&next=${encodeURIComponent(next)}`;
  const { sent } = await sendMail({
    to: email,
    subject: en ? "Your sign-in link — Machiavelli Bourse" : "رابط الدخول إلى ميكافيلي البورصة",
    text: en
      ? `Open this link to sign in (valid ${LINK_MINUTES} minutes, once):\n${link}\n\nIf you didn't ask for it, ignore this email.`
      : `افتح الرابط ده عشان تدخل (صالح ${LINK_MINUTES} دقيقة ولمرة واحدة):\n${link}\n\nلو ما طلبتش الرابط ده، تجاهل الرسالة.`,
    html: mailHtml(
      en ? [`Open the button below to sign in. The link works once, for ${LINK_MINUTES} minutes.`, "If you didn't ask for it, ignore this email."]
         : [`اضغط الزرار عشان تدخل. الرابط بيشتغل مرة واحدة ولمدة ${LINK_MINUTES} دقيقة.`, "لو ما طلبتش الرابط ده، تجاهل الرسالة."],
      { label: en ? "Sign in" : "ادخل", href: link }, en ? "ltr" : "rtl"),
  });

  // Development without an email provider: hand the link back so sign-in can be tested.
  const dev = !mailConfigured() && process.env.NODE_ENV !== "production";
  return Response.json({ ok: true, sent, ...(dev ? { devLink: link } : {}) });
}
