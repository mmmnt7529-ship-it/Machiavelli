/** Refresh cadence shared by the worker and the client countdown. */
export const CYCLE_MS = 15 * 60_000;
/** Wait after the quarter-hour so the vendor has closed the candle. */
export const GRACE_MS = 60_000;

/** Next run time: :00/:15/:30/:45 + 60 s. */
export function nextRun(now: number = Date.now()): number {
  const base = Math.floor(now / CYCLE_MS) * CYCLE_MS + GRACE_MS;
  return base > now ? base : base + CYCLE_MS;
}
