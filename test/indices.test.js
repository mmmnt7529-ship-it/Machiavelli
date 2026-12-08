import test from 'node:test';
import assert from 'node:assert/strict';
import { CapWeightedIndex, EqualWeightIndex, capFactors } from '../src/engine/indices.js';

const members = [{ symbol: 'A', shares: 1000, fff: 1 }, { symbol: 'B', shares: 1000, fff: 0.5 }, { symbol: 'C', shares: 100, fff: 1 }];

test('cap-weighted index: I = Σ P×S×FFF / D, starting at base', () => {
  const idx = new CapWeightedIndex({ id: 'T', base: 1000, members, prices: { A: 10, B: 20, C: 50 } });
  assert.equal(idx.value, 1000);
  assert.equal(idx.compute({ A: 11, B: 20, C: 50 }), 1000 * 26000 / 25000);
});

test('divisor adjustment keeps the index continuous through a 1-for-1 bonus', () => {
  const p0 = { A: 10, B: 20, C: 50 };
  const idx = new CapWeightedIndex({ id: 'T', base: 1000, members, prices: p0 });
  idx.compute({ A: 12, B: 20, C: 50 });
  const before = idx.value;
  const p1 = { A: 6, B: 20, C: 50 }; // ex-bonus price halves, shares double
  idx.adjust({ A: 12, B: 20, C: 50 }, (ms) => { ms.find((m) => m.symbol === 'A').shares *= 2; }, p1);
  assert.ok(Math.abs(idx.compute(p1) - before) < 1e-9);
});

test('weight capping keeps every member at or below the cap', () => {
  const big = [{ symbol: 'A', shares: 1000, fff: 1 }, ...['B', 'C', 'D', 'E', 'F', 'G', 'H'].map((s) => ({ symbol: s, shares: 100, fff: 1 }))];
  const prices = Object.fromEntries(big.map((m) => [m.symbol, 10]));
  const idx = new CapWeightedIndex({ id: 'C', base: 1000, members: big, prices, cap: 0.15 });
  const w = idx.weights(prices);
  assert.ok(Math.max(...Object.values(w)) <= 0.15 + 1e-9);
  assert.ok(Math.abs(Object.values(w).reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.equal(capFactors(big, prices, null).every((x) => x === 1), true);
});

test('equal-weight index moves by the average return and adjusts for actions', () => {
  const idx = new EqualWeightIndex({ id: 'E', base: 1000, members, prices: { A: 10, B: 20, C: 50 } });
  assert.ok(Math.abs(idx.compute({ A: 11, B: 22, C: 55 }) - 1100) < 1e-9);
  idx.adjustMember('A', 0.5);
  assert.ok(Math.abs(idx.compute({ A: 5.5, B: 22, C: 55 }) - 1100) < 1e-9);
});
