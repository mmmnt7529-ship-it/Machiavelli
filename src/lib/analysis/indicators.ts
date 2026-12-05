/**
 * Technical indicators computed in code. The AI never computes these; it only
 * receives the finished numbers and explains them.
 */
export type Series = (number | null)[];

export function sma(values: number[], period: number): Series {
  const out: Series = [];
  let sum = 0;
  values.forEach((v, i) => {
    sum += v;
    if (i >= period) sum -= values[i - period]!;
    out.push(i >= period - 1 ? sum / period : null);
  });
  return out;
}

export function ema(values: number[], period: number): Series {
  const out: Series = [];
  const k = 2 / (period + 1);
  let prev: number | null = null;
  values.forEach((v, i) => {
    if (i < period - 1) return out.push(null);
    if (prev === null) {
      prev = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
    } else {
      prev = v * k + prev * (1 - k);
    }
    out.push(prev);
  });
  return out;
}

/** Wilder's RSI. */
export function rsi(values: number[], period = 14): Series {
  const out: Series = [null];
  let gain = 0, loss = 0;
  for (let i = 1; i < values.length; i++) {
    const d = values[i]! - values[i - 1]!;
    const g = Math.max(d, 0), l = Math.max(-d, 0);
    if (i <= period) {
      gain += g; loss += l;
      if (i === period) {
        gain /= period; loss /= period;
        out.push(loss === 0 ? 100 : 100 - 100 / (1 + gain / loss));
      } else out.push(null);
    } else {
      gain = (gain * (period - 1) + g) / period;
      loss = (loss * (period - 1) + l) / period;
      out.push(loss === 0 ? 100 : 100 - 100 / (1 + gain / loss));
    }
  }
  return out;
}

export function macd(values: number[], fast = 12, slow = 26, signal = 9) {
  const f = ema(values, fast), s = ema(values, slow);
  const line: Series = values.map((_, i) => (f[i] != null && s[i] != null ? f[i]! - s[i]! : null));
  const firstIdx = line.findIndex((x) => x != null);
  const sig: Series = values.map(() => null);
  if (firstIdx >= 0) {
    const compact = line.slice(firstIdx) as number[];
    ema(compact, signal).forEach((v, j) => (sig[firstIdx + j] = v));
  }
  const hist: Series = line.map((v, i) => (v != null && sig[i] != null ? v - sig[i]! : null));
  return { line, signal: sig, hist };
}

export function bollinger(values: number[], period = 20, mult = 2) {
  const mid = sma(values, period);
  const upper: Series = [], lower: Series = [];
  values.forEach((_, i) => {
    if (mid[i] == null) { upper.push(null); lower.push(null); return; }
    const slice = values.slice(i - period + 1, i + 1);
    const m = mid[i]!;
    const sd = Math.sqrt(slice.reduce((a, v) => a + (v - m) ** 2, 0) / period);
    upper.push(m + mult * sd); lower.push(m - mult * sd);
  });
  return { mid, upper, lower };
}

export function stochastic(high: number[], low: number[], close: number[], k = 14, d = 3) {
  const kLine: Series = close.map((c, i) => {
    if (i < k - 1) return null;
    const hh = Math.max(...high.slice(i - k + 1, i + 1));
    const ll = Math.min(...low.slice(i - k + 1, i + 1));
    return hh === ll ? 50 : ((c - ll) / (hh - ll)) * 100;
  });
  const first = kLine.findIndex((x) => x != null);
  const dLine: Series = close.map(() => null);
  if (first >= 0) sma(kLine.slice(first) as number[], d).forEach((v, j) => (dLine[first + j] = v));
  return { k: kLine, d: dLine };
}

/** Session VWAP: resets when `sessionKey` changes. */
export function vwap(bars: { high: number; low: number; close: number; volume: number }[], sessionKey: (i: number) => string): Series {
  let pv = 0, vol = 0, key = "";
  return bars.map((b, i) => {
    const k = sessionKey(i);
    if (k !== key) { pv = 0; vol = 0; key = k; }
    const tp = (b.high + b.low + b.close) / 3;
    pv += tp * b.volume; vol += b.volume;
    return vol ? pv / vol : null;
  });
}

/**
 * Support/resistance from swing pivots, clustered within `tol` (fraction).
 * Returns up to `n` levels each side of the last close, strongest first.
 */
export function supportResistance(
  bars: { high: number; low: number; close: number }[], lookback = 3, tol = 0.012, n = 2,
) {
  const pivots: number[] = [];
  for (let i = lookback; i < bars.length - lookback; i++) {
    const win = bars.slice(i - lookback, i + lookback + 1);
    if (bars[i]!.high === Math.max(...win.map((b) => b.high))) pivots.push(bars[i]!.high);
    if (bars[i]!.low === Math.min(...win.map((b) => b.low))) pivots.push(bars[i]!.low);
  }
  const clusters: { level: number; touches: number }[] = [];
  for (const p of pivots.sort((a, b) => a - b)) {
    const c = clusters.find((x) => Math.abs(x.level - p) / x.level < tol);
    if (c) { c.level = (c.level * c.touches + p) / (c.touches + 1); c.touches++; }
    else clusters.push({ level: p, touches: 1 });
  }
  const last = bars[bars.length - 1]?.close ?? 0;
  const byStrength = (a: { touches: number; level: number }, b: { touches: number; level: number }) =>
    b.touches - a.touches || Math.abs(a.level - last) - Math.abs(b.level - last);
  return {
    support: clusters.filter((c) => c.level < last).sort(byStrength).slice(0, n).map((c) => c.level).sort((a, b) => b - a),
    resistance: clusters.filter((c) => c.level > last).sort(byStrength).slice(0, n).map((c) => c.level).sort((a, b) => a - b),
  };
}

export const lastOf = (s: Series): number | null => {
  for (let i = s.length - 1; i >= 0; i--) if (s[i] != null) return s[i]!;
  return null;
};
