import "server-only";
import { createHash } from "node:crypto";
import { cacheGet, cacheSet } from "../cache";
import { localDate } from "../markets/time";
import { appDb } from "./appdb";

/** Questions are counted per Cairo calendar day. */
export const quotaDay = (now = new Date()) => localDate(now, "Africa/Cairo");

/**
 * Takes one question from today's allowance, atomically: the row only
 * increments while under the limit, so parallel requests cannot overshoot.
 */
export async function consumeAsk(userId: string, limit: number): Promise<{ ok: boolean; used: number; remaining: number; limit: number }> {
  const db = await appDb();
  const day = quotaDay();
  const { rows } = await db.query<{ count: number }>(
    `INSERT INTO ai_usage (user_id, day, count) SELECT $1, $2::date, 1 WHERE $3 > 0
     ON CONFLICT (user_id, day) DO UPDATE SET count = ai_usage.count + 1 WHERE ai_usage.count < $3
     RETURNING count`,
    [userId, day, limit],
  );
  if (!rows[0]) return { ok: false, used: limit, remaining: 0, limit };
  const used = Number(rows[0].count);
  return { ok: true, used, remaining: Math.max(0, limit - used), limit };
}

export async function askUsedToday(userId: string): Promise<number> {
  const db = await appDb();
  const { rows } = await db.query<{ count: number }>(`SELECT count FROM ai_usage WHERE user_id = $1 AND day = $2::date`, [userId, quotaDay()]);
  return Number(rows[0]?.count ?? 0);
}

/**
 * Backstop against clearing cookies to get a fresh anonymous allowance:
 * anonymous visitors share a per-IP daily cap.
 */
export async function consumeIp(ip: string, cap: number): Promise<boolean> {
  // Only a salted hash of the address is kept, for about a day.
  const key = `askip:${createHash("sha256").update(`${process.env.IP_SALT ?? "mb"}:${ip}`).digest("hex").slice(0, 24)}:${quotaDay()}`;
  const used = (await cacheGet<number>(key)) ?? 0;
  if (used >= cap) return false;
  await cacheSet(key, used + 1, 26 * 3600);
  return true;
}

export function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
}
