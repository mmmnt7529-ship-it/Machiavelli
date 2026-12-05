import type { Bar } from "./types";

export type RejectReason = "high_below_low" | "negative_volume" | "ohlc_outside_range" | "limit_breach" | "non_finite";

/**
 * Data-quality gate applied to every bar before it is written.
 * A move beyond the market's daily limit is rejected unless a disclosure
 * explains it (e.g. limits lifted after a corporate action).
 */
export function validateBar(
  bar: Bar,
  prevClose: number | null,
  dailyLimit: number,
  hasDisclosure = false,
): RejectReason | null {
  const nums = [bar.open, bar.high, bar.low, bar.close, bar.volume];
  if (!nums.every(Number.isFinite)) return "non_finite";
  if (bar.high < bar.low) return "high_below_low";
  if (bar.volume < 0) return "negative_volume";
  if (bar.open > bar.high || bar.open < bar.low || bar.close > bar.high || bar.close < bar.low) return "ohlc_outside_range";
  if (prevClose && !hasDisclosure) {
    const move = Math.abs(bar.close / prevClose - 1);
    // Small tolerance for rounding to tick size.
    if (move > dailyLimit + 0.005) return "limit_breach";
  }
  return null;
}

export function filterValid(bars: Bar[], prevClose: number | null, dailyLimit: number) {
  const ok: Bar[] = [];
  const rejected: { bar: Bar; reason: RejectReason }[] = [];
  for (const b of bars) {
    const reason = validateBar(b, prevClose, dailyLimit);
    if (reason) rejected.push({ bar: b, reason });
    else ok.push(b);
  }
  return { ok, rejected };
}
