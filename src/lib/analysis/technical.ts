/** Builds the technical snapshot that the AI reading and the stock page consume. */
import type { Bar } from "../data/types";
import { lastOf, macd, rsi, sma, supportResistance } from "./indicators";

export type Trend = "up" | "down" | "sideways";

export interface TechnicalSnapshot {
  trend: { m15: Trend; daily: Trend; weekly: Trend };
  rsi14: number | null;
  macd: { line: number | null; signal: number | null; hist: number | null };
  sma20: number | null;
  sma50: number | null;
  sma200: number | null;
  lastClose: number;
  volumeVsAvg20: number | null;
  support: number[];
  resistance: number[];
  asOf: string | null;
}

export function trendOf(bars: Bar[]): Trend {
  if (bars.length < 25) return "sideways";
  const closes = bars.map((b) => b.close);
  const s20 = sma(closes, 20);
  const now = s20[s20.length - 1]!;
  const before = s20[s20.length - 6] ?? now;
  const last = closes[closes.length - 1]!;
  const slope = (now - before) / before;
  if (last > now && slope > 0.004) return "up";
  if (last < now && slope < -0.004) return "down";
  return "sideways";
}

export function buildSnapshot(b15: Bar[], daily: Bar[], weekly: Bar[]): TechnicalSnapshot {
  const closes = daily.map((b) => b.close);
  const m = macd(closes);
  const vols = daily.map((b) => b.volume);
  const avg20 = vols.length > 21 ? vols.slice(-21, -1).reduce((a, b) => a + b, 0) / 20 : null;
  const lastVol = vols[vols.length - 1] ?? null;
  const sr = supportResistance(daily.slice(-120));
  const last = daily[daily.length - 1];
  return {
    trend: { m15: trendOf(b15), daily: trendOf(daily), weekly: trendOf(weekly) },
    rsi14: lastOf(rsi(closes, 14)),
    macd: { line: lastOf(m.line), signal: lastOf(m.signal), hist: lastOf(m.hist) },
    sma20: lastOf(sma(closes, 20)),
    sma50: lastOf(sma(closes, 50)),
    sma200: lastOf(sma(closes, 200)),
    lastClose: last?.close ?? 0,
    volumeVsAvg20: avg20 && lastVol != null ? lastVol / avg20 : null,
    support: sr.support,
    resistance: sr.resistance,
    asOf: last ? new Date(last.time * 1000).toISOString() : null,
  };
}
