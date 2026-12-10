import "server-only";
import { rm } from "node:fs/promises";
import path from "node:path";
import { appDb } from "./appdb";
import { RECEIPTS_DIR } from "./payments";

/** Tables keyed by user_id that are included in an export (sessions and login links are not personal content). */
const USER_TABLES = ["consents", "ai_usage", "payment_requests", "subscriptions", "notifications", "watchlists", "trades", "alerts", "drawings"] as const;

/** Everything the server holds about a user, as plain JSON (right of access). */
export async function exportUser(userId: string) {
  const db = await appDb();
  const user = (await db.query(
    `SELECT id, email, name, role, plan, plan_until, prefs, created_at FROM users WHERE id = $1`, [userId])).rows[0] ?? null;
  const out: Record<string, unknown> = { user };
  for (const t of USER_TABLES) {
    const exists = (await db.query<{ t: string | null }>(`SELECT to_regclass($1)::text AS t`, [`public.${t}`])).rows[0]?.t;
    if (!exists) continue;
    out[t] = (await db.query(`SELECT * FROM ${t} WHERE user_id = $1`, [userId])).rows;
  }
  out.sessions = (await db.query<{ n: string }>(`SELECT count(*)::text AS n FROM sessions WHERE user_id = $1`, [userId])).rows[0]?.n ?? "0";
  return out;
}

/**
 * Right to erasure. Payment records are kept for tax purposes without any
 * identifying field; receipts, consents, sessions and everything else go.
 */
export async function deleteUser(userId: string): Promise<void> {
  const db = await appDb();
  const user = (await db.query<{ email: string | null }>(`SELECT email FROM users WHERE id = $1`, [userId])).rows[0];
  if (!user) return;
  const receipts = (await db.query<{ receipt_path: string }>(
    `SELECT receipt_path FROM payment_requests WHERE user_id = $1 AND receipt_path IS NOT NULL`, [userId])).rows;
  await db.query(
    `INSERT INTO payment_archive (reference, plan, period, amount, currency, method, status, created_at, reviewed_at, bundle)
     SELECT reference, plan, period, amount, currency, method, status, created_at, reviewed_at, bundle
       FROM payment_requests WHERE user_id = $1 AND status IN ('approved','paid')
     ON CONFLICT (reference) DO NOTHING`, [userId]);
  if (user.email) await db.query(`DELETE FROM login_tokens WHERE lower(email) = lower($1)`, [user.email]);
  await db.query(`DELETE FROM users WHERE id = $1`, [userId]); // cascades to every user_id table
  for (const r of receipts) {
    if (/^[0-9a-f-]{36}\.webp$/i.test(r.receipt_path)) await rm(path.join(/*turbopackIgnore: true*/ RECEIPTS_DIR, r.receipt_path), { force: true });
  }
}
