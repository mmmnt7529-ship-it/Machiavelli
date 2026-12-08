import test from 'node:test';
import assert from 'node:assert/strict';
import { cfg, broker } from './helpers.js';
import { Account } from '../src/engine/account.js';
import { computeTradeFees } from '../src/engine/fees.js';

test('buy/sell P&L is exact and net of every fee', () => {
  const a = new Account({ cfg, broker, cash: 100000 });
  a.applyFill({ side: 'BUY', symbol: 'X', priceMilli: 10000, qty: 1000, orderId: 'o1' });
  const bf = computeTradeFees({ side: 'BUY', value: 10000, broker, cfg }).total;
  assert.equal(a.cash, +(100000 - 10000 - bf).toFixed(2));
  assert.equal(a.avgPrice('X'), 10);
  assert.ok(Math.abs(a.avgCost('X') - (10000 + bf) / 1000) < 1e-12);
  const r = a.applyFill({ side: 'SELL', symbol: 'X', priceMilli: 11000, qty: 400, orderId: 'o2' });
  const sf = computeTradeFees({ side: 'SELL', value: 4400, broker, cfg }).total;
  const expected = 4400 - sf - 0.4 * (10000 + bf);
  assert.ok(Math.abs(r.realized - +expected.toFixed(2)) < 0.01);
  assert.equal(a.positions.get('X').qty, 600);
});

test('sale proceeds: tradable now, withdrawable only after settlement (T+1)', () => {
  const a = new Account({ cfg, broker, cash: 0 });
  a.positions.set('X', { symbol: 'X', qty: 100, pendingQty: 0, boughtToday: 0, costBasis: 900, priceCost: 900, realized: 0 });
  a.applyFill({ side: 'SELL', symbol: 'X', priceMilli: 10000, qty: 100, orderId: 's' });
  assert.ok(a.availableCash() > 990);
  assert.equal(a.withdrawable(), 0);
  a.endOfDay();
  assert.ok(a.withdrawable() > 990);
});

test('T+0: shares bought today are not sellable unless the stock is T+0 eligible', () => {
  const a = new Account({ cfg, broker, cash: 100000 });
  a.applyFill({ side: 'BUY', symbol: 'X', priceMilli: 10000, qty: 100, orderId: 'b' });
  assert.equal(a.sellableQty('X', false), 0);
  assert.equal(a.sellableQty('X', true), 100);
  a.endOfDay();
  assert.equal(a.sellableQty('X', false), 100);
  a.reserveSell('s1', 'X', 30);
  assert.equal(a.sellableQty('X', false), 70);
});

test('margin: buying power, maintenance call and liquidation thresholds', () => {
  const mb = { ...broker, margin: true };
  const a = new Account({ cfg, broker: mb, cash: 100000, useMargin: true });
  assert.equal(a.buyingPower({}, true), 200000);   // 50% initial margin
  assert.equal(a.buyingPower({}, false), 100000);
  a.cash = -100000;
  a.positions.set('M', { symbol: 'M', qty: 20000, pendingQty: 0, boughtToday: 0, costBasis: 200000, priceCost: 200000, realized: 0 });
  const isM = () => true;
  assert.equal(a.marginStatus({ M: 10000 }, isM).state, 'OK');         // equity 100k / 200k = 50%
  assert.equal(a.marginStatus({ M: 7500 }, isM).state, 'CALL');        // 50k / 150k = 33%
  assert.equal(a.marginStatus({ M: 6500 }, isM).state, 'LIQUIDATE');   // 30k / 130k = 23%
  a.endOfDay();
  assert.equal(a.interestPaid, 73.97); // 100,000 × 27% / 365, rounded to the piaster
});
