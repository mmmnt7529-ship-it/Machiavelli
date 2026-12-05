import { cacheGet, cacheSet } from "../cache";

export const DAILY_LIMIT: Record<"free" | "pro", number> = { free: 10, pro: 200 };

/** Count questions per user (or anonymous id) per UTC day. */
export async function consume(userKey: string, plan: "free" | "pro" = "free") {
  const day = new Date().toISOString().slice(0, 10);
  const key = `quota:${userKey}:${day}`;
  const used = (await cacheGet<number>(key)) ?? 0;
  const limit = DAILY_LIMIT[plan];
  if (used >= limit) return { ok: false, remaining: 0, limit };
  await cacheSet(key, used + 1, 26 * 3600);
  return { ok: true, remaining: limit - used - 1, limit };
}

export async function remaining(userKey: string, plan: "free" | "pro" = "free") {
  const day = new Date().toISOString().slice(0, 10);
  const used = (await cacheGet<number>(`quota:${userKey}:${day}`)) ?? 0;
  return Math.max(0, DAILY_LIMIT[plan] - used);
}
