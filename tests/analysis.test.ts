import { test } from "node:test";
import assert from "node:assert/strict";
import { sma, ema, rsi, bollinger, macd, lastOf } from "../src/lib/analysis/indicators";
import { validateBar } from "../src/lib/data/quality";

const close = (n: number) => +n.toFixed(6);

test("sma / ema", () => {
  assert.deepEqual(sma([1, 2, 3, 4, 5], 3), [null, null, 2, 3, 4]);
  const e = ema([1, 2, 3, 4, 5], 3);
  assert.equal(e[2], 2); // seeded with SMA
  assert.equal(close(e[4]!), 4);
});

test("rsi bounds and extremes", () => {
  const up = Array.from({ length: 30 }, (_, i) => 10 + i);
  assert.equal(lastOf(rsi(up)), 100);
  const zig = Array.from({ length: 60 }, (_, i) => 10 + (i % 2));
  const v = lastOf(rsi(zig))!;
  assert.ok(v > 40 && v < 60, `rsi of alternating series ~50, got ${v}`);
});

test("bollinger is symmetric around sma; macd histogram = macd - signal", () => {
  const xs = Array.from({ length: 40 }, (_, i) => 100 + Math.sin(i / 3) * 5);
  const b = bollinger(xs);
  const i = 39;
  assert.equal(close(b.upper[i]! - b.mid[i]!), close(b.mid[i]! - b.lower[i]!));
  const m = macd(xs);
  const j = xs.length - 1;
  assert.equal(close(m.hist[j]!), close(m.line[j]! - m.signal[j]!));
});

test("data quality rules", () => {
  const ok = { time: 0, open: 10, high: 11, low: 9.5, close: 10.5, volume: 100, value: 1000 };
  assert.equal(validateBar(ok, 10, 0.2), null);
  assert.equal(validateBar({ ...ok, high: 9, low: 10 }, 10, 0.2), "high_below_low");
  assert.equal(validateBar({ ...ok, volume: -1 }, 10, 0.2), "negative_volume");
  assert.equal(validateBar({ ...ok, close: 12 }, 10, 0.2), "ohlc_outside_range");
  assert.equal(validateBar({ ...ok, open: 13, high: 13.5, close: 13 }, 10, 0.2), "limit_breach");
  assert.equal(validateBar({ ...ok, open: 13, high: 13.5, close: 13 }, 10, 0.2, true), null);
  assert.equal(validateBar({ ...ok, close: NaN }, 10, 0.2), "non_finite");
});
