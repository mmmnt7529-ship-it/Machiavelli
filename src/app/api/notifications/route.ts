import { appDb } from "@/lib/server/appdb";
import { currentUser } from "@/lib/server/session";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await currentUser();
  if (!user) return Response.json({ notifications: [] });
  const db = await appDb();
  const { rows } = await db.query(
    `SELECT id, kind, title_ar, title_en, body_ar, body_en, link, to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS created_at, read_at IS NOT NULL AS read_at
       FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30`, [user.id]);
  return Response.json({ notifications: rows }, { headers: { "Cache-Control": "no-store" } });
}

/** Marks every notification read. */
export async function POST() {
  const user = await currentUser();
  if (user) {
    const db = await appDb();
    await db.query(`UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL`, [user.id]);
  }
  return Response.json({ ok: true });
}
