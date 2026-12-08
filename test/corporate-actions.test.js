import test from 'node:test';
import assert from 'node:assert/strict';
import { cfg } from './helpers.js';
import { applyBonus, applySplit, terp, rightsDilutionLoss, tenderProRata, exDividendPrice } from '../src/engine/corporate-actions.js';

test('ex-dividend reference price', () => {
  assert.equal(exDividendPrice(84600, 3.0, cfg), 81600);
});

test('bonus shares 1-for-4: price / 1.25, new shares pending, cost basis unchanged', () => {
  const r = applyBonus({ pMilli: 10000, qty: 1001, costBasis: 10010, ratio: 0.25, cfg });
  assert.equal(r.pAdjMilli, 8000);
  assert.equal(r.newShares, 250);       // floor(1001 × 0.25) = 250, fraction 0.25 → cash
  assert.equal(r.cashInLieu, 2);        // 0.25 × 8.00
  assert.equal(r.newQty, 1251);
  assert.ok(Math.abs(r.newAvgPrice - 10010 / 1251) < 1e-12);
});

test('stock split 2-for-1 and reverse split 1-for-10', () => {
  const s = applySplit({ pMilli: 50000, qty: 300, costBasis: 15000, n: 2, m: 1, cfg });
  assert.deepEqual([s.newQty, s.pAdjMilli, s.costBasis], [600, 25000, 15000]);
  const r = applySplit({ pMilli: 400, qty: 1005, costBasis: 402, n: 1, m: 10, cfg });
  assert.equal(r.newQty, 100);
  assert.equal(r.pAdjMilli, 4000);
  assert.equal(r.cashInLieu, 2);        // 0.5 share × 4.00
  assert.ok(Math.abs(r.costBasis - 402 * (100 / 100.5)) < 1e-9);
});

test('TERP and dilution for a 1-for-4 rights issue at 5 when price is 10', () => {
  const x = terp({ N: 4, P: 10, M: 1, S: 5 });
  assert.equal(x.terp, 9);
  assert.equal(x.rightValuePerOld, 1);
  assert.equal(x.rightValuePerNew, 4);
  assert.equal(rightsDilutionLoss({ qty: 1000, N: 4, P: 10, M: 1, S: 5 }), 1000);
});

test('tender offer pro-rata', () => {
  assert.deepEqual(tenderProRata({ tendered: 1000, sought: 900, totalTendered: 800 }), { accepted: 1000, returned: 0, ratio: 1 });
  const r = tenderProRata({ tendered: 1000, sought: 600, totalTendered: 1200 });
  assert.equal(r.accepted, 500); assert.equal(r.returned, 500);
});
