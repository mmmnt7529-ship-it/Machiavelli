import { localParts } from "../markets/time";
import type { Bar } from "./types";

/** Group bars into buckets by key, preserving order. */
export function rollup(bars: Bar[], keyOf: (b: Bar) => string): Bar[] {
  const out: Bar[] = [];
  let curKey: string | null = null;
  let cur: Bar | null = null;
  for (const b of bars) {
    const k = keyOf(b);
    if (k !== curKey || !cur) {
      if (cur) out.push(cur);
      curKey = k;
      cur = { ...b };
    } else {
      cur.high = Math.max(cur.high, b.high);
      cur.low = Math.min(cur.low, b.low);
      cur.close = b.close;
      cur.volume += b.volume;
      cur.value += b.value;
    }
  }
  if (cur) out.push(cur);
  return out;
}

export function toHourly(bars15: Bar[], tz: string): Bar[] {
  return rollup(bars15, (b) => {
    const p = localParts(new Date(b.time * 1000), tz);
    return `${p.year}-${p.month}-${p.day}-${p.hour}`;
  });
}

export function toWeekly(daily: Bar[], tz: string): Bar[] {
  return rollup(daily, (b) => {
    const d = new Date(b.time * 1000);
    const p = localParts(d, tz);
    // Week key: local date of the Sunday that starts the week.
    const start = Date.UTC(p.year, p.month - 1, p.day - p.weekday);
    return String(start);
  });
}

export function toMonthly(daily: Bar[], tz: string): Bar[] {
  return rollup(daily, (b) => {
    const p = localParts(new Date(b.time * 1000), tz);
    return `${p.year}-${p.month}`;
  });
}

/** Heikin-Ashi transform (display only). */
export function heikinAshi(bars: Bar[]): Bar[] {
  const out: Bar[] = [];
  bars.forEach((b, i) => {
    const close = (b.open + b.high + b.low + b.close) / 4;
    const open = i === 0 ? (b.open + b.close) / 2 : (out[i - 1]!.open + out[i - 1]!.close) / 2;
    out.push({ ...b, open, close, high: Math.max(b.high, open, close), low: Math.min(b.low, open, close) });
  });
  return out;
}
