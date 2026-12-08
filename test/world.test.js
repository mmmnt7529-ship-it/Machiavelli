import test from 'node:test';
import assert from 'node:assert/strict';
import { cfg } from './helpers.js';
import * as C from '../src/career/career.js';
import * as S from '../src/career/story.js';
import * as W from '../src/career/world.js';
import * as A from '../src/career/assets.js';

const fresh = (seed = 'w1') => {
  const k = C.newCareer({ cfg, name: 't', background: 'heir', seed, universe: 'core' });
  S.initStory(k);
  W.initGlobal(k);
  return k;
};
const days = (k, n) => { for (let i = 0; i < n; i++) { k.dayIndex++; S.advanceWorld(k); } };

test('world markets move within sane ranges and produce headlines', () => {
  for (const seed of ['w1', 'w2', 'w3']) {
    const k = fresh(seed);
    days(k, 60);
    const g = k.world.global;
    assert.ok(g.px.spx > 3500 && g.px.spx < 9000, `spx ${g.px.spx}`);
    assert.ok(g.px.brent > 40 && g.px.brent < 140, `brent ${g.px.brent}`);
    assert.ok(g.px.btc > 30000 && g.px.btc < 250000, `btc ${g.px.btc}`);
    assert.ok(g.px.eurusd > 0.9 && g.px.eurusd < 1.4);
    assert.ok(g.headlines.length > 0);
    for (const h of g.headlines) assert.ok(h.ar && h.region);
    for (const k2 of Object.keys(g.hl)) assert.ok(g.hl[k2].l <= g.hl[k2].h);
    assert.ok(k.world.macro.gold > 2000);
  }
});

test('the world is deterministic per seed', () => {
  const a = fresh('det'), b = fresh('det');
  days(a, 15); days(b, 15);
  assert.deepEqual(a.world.global.px, b.world.global.px);
});

test('gold: buying jewellery costs making fees, selling back loses the spread', () => {
  const k = fresh();
  A.initAssets(k);
  const w0 = k.wallet;
  const r = A.buyGold(k, 'GOLD21', 10);
  assert.ok(r.ok);
  assert.ok(k.wallet < w0);
  const s = A.sellGold(k, 'GOLD21', 10);
  assert.ok(s.ok && s.pnl < 0, 'round trip on jewellery should lose money');
  const lossJ = w0 - k.wallet;
  const w1 = k.wallet;
  A.buyGold(k, 'GOLD24', 10); A.sellGold(k, 'GOLD24', 10);
  assert.ok(w1 - k.wallet < lossJ, 'bars are cheaper to round-trip than jewellery');
  assert.equal(A.buyGold(k, 'GOLD24', 1e6).reason, 'CASH');
});

test('crypto: P2P premium, spot buy/sell and wealth includes the holdings', () => {
  const k = fresh();
  A.initAssets(k);
  const before = C.wealth(k, cfg);
  const r = A.p2p(k, 'buy', 20000);
  assert.ok(r.ok && r.rate > k.world.macro.usd);
  assert.ok(A.cryptoTrade(k, 'buy', 'BTC', r.usdt / 2).ok);
  const after = C.wealth(k, cfg);
  assert.ok(after < before && after > before - 2500, `${before} → ${after}`);
  assert.ok(A.cryptoTrade(k, 'sell', 'BTC', 1e9).ok);
  assert.equal(k.assets.crypto.hold.BTC.qty, 0);
});

test('futures: high leverage gets liquidated when the range touches the liquidation price', () => {
  const k = fresh('liq');
  A.initAssets(k);
  A.p2p(k, 'buy', 50000);
  const r = A.openLev(k, 'BTCPERP', 1, 20000, 50);
  assert.ok(r.ok);
  assert.ok(Math.abs(r.pos.liq / r.pos.entry - 1) < 0.02);
  assert.equal(A.openLev(k, 'BTCPERP', 1, 1000, 100).reason, 'LEV');
  // force a range that crosses the liquidation price
  k.world.global.hl.btc = { o: r.pos.entry, c: r.pos.entry, h: r.pos.entry * 1.01, l: r.pos.liq * 0.99 };
  const ev = A.settleAssets(k);
  assert.ok(ev.some((e) => e.type === 'liquidated'));
  assert.equal(k.assets.crypto.perps.length, 0);
  assert.equal(k.assets.liquidations, 1);
});

test('forex: regulated broker caps leverage and protects against negative balance', () => {
  const k = fresh('fx1');
  A.initAssets(k);
  assert.ok(A.fxOpenAccount(k, 'regulated').ok);
  assert.ok(A.fxDeposit(k, 30000).ok);
  assert.equal(A.openLev(k, 'EURUSD', 1, 10000, 100).reason, 'LEV');
  const r = A.openLev(k, 'EURUSD', 1, 15000, 30);
  assert.ok(r.ok);
  // a crash far through the stop
  A.closeLev(k, r.pos.id, { at: r.pos.entry * 0.5 });
  assert.equal(k.assets.fx.cash, 0);
});

test('forex: the bonus broker uses the bonus as bait and can freeze withdrawals', () => {
  let scams = 0, lots = 0;
  for (let i = 0; i < 12; i++) {
    const k = fresh(`fxb${i}`);
    A.initAssets(k);
    A.fxOpenAccount(k, 'bonus');
    const d = A.fxDeposit(k, 40000);
    assert.ok(d.ok && d.bonus > 0);
    const w = A.fxWithdraw(k, 400);
    if (w.reason === 'BONUS_LOTS') { lots++; k.assets.fx.lots = 1e6; }
    const w2 = A.fxWithdraw(k, 400);
    if (w2.reason === 'SCAM') scams++;
  }
  assert.equal(lots, 12, 'bonus always locks withdrawals until a lot volume is traded');
  assert.ok(scams >= 4, `scam freezes: ${scams}`);
});

test('evening settles leveraged positions and the story keeps running', () => {
  const k = fresh('ev');
  A.initAssets(k);
  A.p2p(k, 'buy', 60000);
  assert.ok(A.openLev(k, 'BTCPERP', -1, 5000, 10).ok);
  for (let i = 0; i < 5; i++) { C.skipDay(k, cfg); S.evening(k, cfg, {}); }
  assert.ok(Number.isFinite(C.wealth(k, cfg)));
  for (const p of k.assets.crypto.perps || []) assert.ok(p.fees > 0);
});
