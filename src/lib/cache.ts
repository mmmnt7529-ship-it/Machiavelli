/** Small KV cache: Redis when configured, memory otherwise. */
const mem = new Map<string, { exp: number; v: string }>();
type RedisLike = { get(k: string): Promise<string | null>; set(k: string, v: string, mode: "EX", s: number): Promise<unknown> };
const g = globalThis as unknown as { __mbRedis?: RedisLike | null };

async function redis(): Promise<RedisLike | null> {
  if (g.__mbRedis !== undefined) return g.__mbRedis;
  if (!process.env.REDIS_URL) return (g.__mbRedis = null);
  const { default: Redis } = await import("ioredis");
  g.__mbRedis = new Redis(process.env.REDIS_URL) as unknown as RedisLike;
  return g.__mbRedis;
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  const r = await redis();
  if (r) {
    const v = await r.get(key);
    return v ? (JSON.parse(v) as T) : null;
  }
  const hit = mem.get(key);
  if (!hit || hit.exp < Date.now()) return null;
  return JSON.parse(hit.v) as T;
}

export async function cacheSet(key: string, value: unknown, ttlSec: number) {
  const v = JSON.stringify(value);
  const r = await redis();
  if (r) return void (await r.set(key, v, "EX", ttlSec));
  mem.set(key, { exp: Date.now() + ttlSec * 1000, v });
  if (mem.size > 5000) mem.clear();
}

const inflight = new Map<string, Promise<unknown>>();
/** Get-or-compute with request coalescing: concurrent visitors share one generation. */
export async function memoize<T>(key: string, ttlSec: number, fn: () => Promise<T>): Promise<T> {
  const hit = await cacheGet<T>(key);
  if (hit) return hit;
  const running = inflight.get(key);
  if (running) return running as Promise<T>;
  const p = fn()
    .then(async (v) => {
      await cacheSet(key, v, ttlSec);
      return v;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

export const slotKey = () => Math.floor(Date.now() / (15 * 60_000));
