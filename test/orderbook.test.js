import test from 'node:test';
import assert from 'node:assert/strict';
import { cfg, std, strict, ord } from './helpers.js';
import { OrderBook, Phase, Reject } from '../src/engine/orderbook.js';

function book(ref = 10000, regime = std) { const b = new OrderBook('TST', cfg, regime, ref); b.phase = Phase.CONTINUOUS; return b; }

test('price-time priority and partial fills', () => {
  const b = book();
  const a1 = ord('A', 'BUY', 9990, 100), a2 = ord('B', 'BUY', 9990, 100), a3 = ord('C', 'BUY', 10000, 50);
  b.submit(a1, 0); b.submit(a2, 0); b.submit(a3, 0);
  const s = ord('S', 'SELL', 9990, 120);
  const r = b.submit(s, 1);
  assert.deepEqual(r.trades.map((t) => [t.buyOwner, t.price, t.qty]), [['C', 10000, 50], ['A', 9990, 70]]);
  assert.equal(a1.remaining, 30); assert.equal(a1.status, 'PARTIAL');
  assert.equal(a2.remaining, 100);
  assert.equal(s.status, 'FILLED');
});

test('market order walks the book and cancels the remainder', () => {
  const b = book();
  b.submit(ord('A', 'SELL', 10010, 100), 0);
  b.submit(ord('B', 'SELL', 10050, 100), 0);
  const m = ord('M', 'BUY', null, 250);
  const r = b.submit(m, 1);
  assert.equal(r.trades.length, 2);
  assert.equal(m.filled, 200);
  assert.equal(m.status, 'PARTIAL_CANCELLED');
  assert.equal(b.bestAsk(), null);
});

test('rejections: outside band, invalid tick, bad qty, suspended', () => {
  const b = book();
  assert.equal(b.submit(ord('A', 'BUY', 11100, 1), 0).reason, Reject.OUTSIDE_BAND); // trigger band is 10%
  assert.equal(b.submit(ord('A', 'BUY', 10005, 1), 0).reason, Reject.INVALID_TICK);
  assert.equal(b.submit(ord('A', 'BUY', 10000, 0), 0).reason, Reject.INVALID_QTY);
  b.phase = Phase.SUSPENDED;
  assert.equal(b.submit(ord('A', 'BUY', 10000, 1), 0).reason, Reject.STOCK_SUSPENDED);
});

test('self-trade prevention cancels the resting order', () => {
  const b = book();
  const rest = ord('PLAYER', 'SELL', 10000, 100, { stp: true });
  b.submit(rest, 0);
  b.submit(ord('X', 'SELL', 10010, 100), 0);
  const r = b.submit(ord('PLAYER', 'BUY', 10010, 100, { stp: true }), 1);
  assert.equal(rest.status, 'CANCELLED');
  assert.equal(rest.cancelReason, 'SELF_TRADE_PREVENTION');
  assert.equal(r.trades.length, 1);
  assert.equal(r.trades[0].sellOwner, 'X');
});

test('amend: qty decrease keeps priority, price change loses it', () => {
  const b = book();
  const a = ord('A', 'BUY', 9990, 100), c = ord('C', 'BUY', 9990, 100);
  b.submit(a, 0); b.submit(c, 0);
  b.amend(a.id, { qty: 60 }, 1);
  assert.equal(b.bids[0].orders[0], a);
  b.amend(a.id, { price: 9980 }, 2);
  b.amend(a.id, { price: 9990 }, 3);
  assert.equal(b.bids[0].orders[0], c);
  assert.equal(b.bids[0].orders[1], a);
});

test('opening auction: max volume, then min imbalance, then closest to reference', () => {
  const b = new OrderBook('TST', cfg, std, 10000);
  b.phase = Phase.PRE_OPEN;
  b.submit(ord('B1', 'BUY', 10100, 300), 0);
  b.submit(ord('B2', 'BUY', 10000, 200), 0);
  b.submit(ord('S1', 'SELL', 9900, 200), 0);
  b.submit(ord('S2', 'SELL', 10000, 200), 0);
  b.submit(ord('S3', 'SELL', 10100, 500), 0);
  // at 10000: buy 500, sell 400 → 400 ; at 10100: buy 300, sell 900 → 300 ; at 9900: buy 500 sell 200 → 200
  const ind = b.indicative();
  assert.equal(ind.price, 10000); assert.equal(ind.volume, 400);
  const u = b.uncross(1);
  assert.equal(u.trades.reduce((s, t) => s + t.qty, 0), 400);
  assert.ok(u.trades.every((t) => t.price === 10000));
  assert.equal(b.phase, Phase.CONTINUOUS);
  assert.ok(b.bestBid() < b.bestAsk());
  assert.equal(b.stats.open, 10000);
});

test('auction tie-break: equal volume & imbalance → closest to reference', () => {
  const b = new OrderBook('TST', cfg, std, 10000);
  b.phase = Phase.PRE_OPEN;
  b.submit(ord('B', 'BUY', 10200, 100), 0);
  b.submit(ord('S', 'SELL', 9800, 100), 0);
  // 9800, 10000 and 10200 all execute 100 with zero imbalance; the reference (10000) wins.
  assert.equal(b.indicative().price, 10000);
  const u = b.uncross(1);
  assert.equal(u.trades[0].price, 10000);
});

test('halt trigger at 10%, resume with widened 20% band via auction', () => {
  const b = book();
  b.submit(ord('S', 'SELL', 11000, 100), 0);
  b.submit(ord('B', 'BUY', 11000, 50), 5);
  assert.equal(b.phase, Phase.HALTED);
  assert.equal(b.haltUntil, 35);
  assert.equal(b.band.upper, 11000);
  // orders accepted (no matching) during halt
  b.submit(ord('B2', 'BUY', 11000, 50), 10);
  assert.equal(b.stats.trades, 1);
  b.submit(ord('S2', 'SELL', 11500, 10), 20); // outside the trigger band during halt
  const r = b.resume(35);
  assert.equal(b.phase, Phase.CONTINUOUS);
  assert.equal(b.band.upper, 12000);
  assert.ok(r.trades.length >= 1);
  assert.equal(b.submit(ord('X', 'BUY', 11900, 1), 36).accepted, true);
});

test('strict regime: hard ±10% limit, no halt, locked limit-up queue', () => {
  const b = book(684, strict);
  b.submit(ord('S', 'SELL', 752, 100), 0);
  b.submit(ord('B', 'BUY', 752, 1000), 1);
  assert.equal(b.phase, Phase.CONTINUOUS);
  assert.ok(b.isLockedUp());
  assert.equal(b.totalQty('BUY'), 900);
  assert.equal(b.submit(ord('B', 'BUY', 753, 1), 2).reason, Reject.OUTSIDE_BAND);
});

test('closing price = VWAP of last 30 minutes; closing session trades only at that price', () => {
  const b = book();
  b.submit(ord('S', 'SELL', 10000, 100), 800); b.submit(ord('B', 'BUY', 10000, 100), 800);   // outside window
  b.submit(ord('S', 'SELL', 10100, 100), 850); b.submit(ord('B', 'BUY', 10100, 100), 850);
  b.submit(ord('S', 'SELL', 10200, 300), 860); b.submit(ord('B', 'BUY', 10200, 300), 860);
  const close = b.computeClosingPrice(870);
  assert.equal(close, 10180); // (10.1×100 + 10.2×300)/400 = 10.175 → nearest tick 10.18
  b.startClosingSession(close);
  assert.equal(b.submit(ord('X', 'BUY', 10100, 10), 871).reason, Reject.CLOSING_PRICE_ONLY);
  b.submit(ord('Y', 'SELL', close, 10), 871);
  const r = b.submit(ord('Z', 'BUY', null, 10), 872);
  assert.equal(r.trades[0].price, close);
});

test('end of day expires DAY orders but keeps GTC', () => {
  const b = book();
  const d = ord('A', 'BUY', 9900, 10), g = ord('B', 'BUY', 9900, 10, { tif: 'GTC' });
  b.submit(d, 0); b.submit(g, 0);
  const keep = b.endOfDay();
  assert.deepEqual(keep, [g]);
  assert.equal(d.status, 'EXPIRED');
});
