import test from 'node:test';
import assert from 'node:assert/strict';
import { cfg } from './helpers.js';
import { MarketSim } from '../src/engine/market.js';
import { buildReport } from '../src/engine/report.js';
import { COMPANIES, PRIOR_INDEX_LEVELS } from '../src/content/companies.js';

const mk = (o = {}) => new MarketSim({ cfg, companies: COMPANIES, priorIndexLevels: PRIOR_INDEX_LEVELS, date: '2026-12-13', ...o });
const runUntil = (sim, minute) => { while (sim.now < minute && sim.step()); };

test('a full day is deterministic for a given seed', () => {
  const a = mk({ seed: 'det' }).runToEnd();
  const b = mk({ seed: 'det' }).runToEnd();
  const closes = (s) => [...s.stocks.values()].map((x) => [x.c.symbol, x.book.closePrice, x.book.stats.volume]);
  assert.deepEqual(closes(a), closes(b));
  assert.equal(a.phase, 'CLOSED');
  const c = mk({ seed: 'other' }).runToEnd();
  assert.notDeepEqual(closes(a), closes(c));
});

test('prices emerge with sane daily ranges and respect bands', () => {
  const s = mk({ seed: 'ranges' }).runToEnd();
  for (const st of s.stocks.values()) {
    const b = st.book;
    assert.ok(b.stats.trades > 50, `${st.c.symbol} traded`);
    assert.ok(b.stats.high <= b.hardBand.upper && b.stats.low >= b.hardBand.lower);
    assert.ok(b.closePrice >= b.hardBand.lower && b.closePrice <= b.hardBand.upper);
  }
  const f = s.flowsSummary();
  assert.ok(Math.abs(f.EG.net + f.AR.net + f.FR.net) < 1e-3);   // every buy has a seller
  assert.ok(Math.abs(f.IND.net + f.INST.net) < 1e-3);
});

test('player market buy fills with fees; non-T+0 shares cannot be sold the same day', () => {
  const s = mk({ seed: 'player' });
  runUntil(s, 10 * 60 + 30);
  const r = s.placeOrder({ symbol: 'SACM', side: 'BUY', type: 'MARKET', qty: 200 });
  assert.ok(r.ok);
  assert.ok(s.playerFills.length > 0);
  assert.ok(s.account.feesTotal > 0);
  const filled = s.account.positions.get('SACM').qty;
  const sell = s.placeOrder({ symbol: 'SACM', side: 'SELL', type: 'LIMIT', price: 18.3, qty: filled });
  assert.equal(sell.reason, 'NOT_T0_ELIGIBLE');
  const big = s.placeOrder({ symbol: 'DCBK', side: 'BUY', type: 'LIMIT', price: 84.6, qty: 1_000_000 });
  assert.equal(big.reason, 'INSUFFICIENT_FUNDS');
});

test('T+0 eligible stock can be round-tripped intraday', () => {
  const s = mk({ seed: 't0' });
  runUntil(s, 10 * 60 + 20);
  assert.ok(s.placeOrder({ symbol: 'DCBK', side: 'BUY', type: 'MARKET', qty: 100 }).ok);
  const q = s.account.positions.get('DCBK').qty;
  assert.ok(q > 0);
  assert.ok(s.placeOrder({ symbol: 'DCBK', side: 'SELL', type: 'MARKET', qty: q }).ok);
});

test('pre-open orders rest without trading; at-close orders execute at the closing price', () => {
  const s = mk({ seed: 'close' });
  runUntil(s, 9 * 60 + 45);
  const r = s.placeOrder({ symbol: 'NTOB', side: 'BUY', type: 'LIMIT', price: 30.0, qty: 50 });
  assert.ok(r.ok);
  assert.equal(s.stock('NTOB').book.stats.trades, 0);
  const ac = s.placeOrder({ symbol: 'NTOB', side: 'BUY', type: 'AT_CLOSE', qty: 50 });
  assert.equal(ac.rec.status, 'QUEUED_AT_CLOSE');
  s.runToEnd();
  for (const f of s.playerFills.filter((x) => x.orderId === ac.id)) assert.equal(f.price, s.stock('NTOB').book.closePrice);
});

test('suspension: WAHA stops trading and rejects new orders', () => {
  const s = mk({ seed: 'susp' });
  const t = s.stories.find((x) => x.id === 'leak_WAHA').stages.find((x) => x.key === 'suspension').t;
  runUntil(s, t + 1);
  assert.equal(s.stock('WAHA').book.phase, 'SUSPENDED');
  assert.equal(s.placeOrder({ symbol: 'WAHA', side: 'BUY', type: 'LIMIT', price: 6.5, qty: 10 }).reason, 'STOCK_SUSPENDED');
});

test('black day triggers the market-wide circuit breaker', () => {
  let hit = 0;
  for (const seed of ['a', 'b', 'c']) {
    const s = mk({ seed, scenario: 'black_day' }).runToEnd();
    if (s.feed.news.some((n) => n.key === 'market_halt' || n.key === 'market_closed_day')) hit++;
  }
  assert.ok(hit >= 2, `circuit breaker fired on ${hit}/3 black days`);
});

test('pump & dump: syndicate ends flat-to-profitable and the report reveals it', () => {
  const s = mk({ seed: 'pump' });
  const tg = s.stories.find((x) => x.id === 'pump_OBEN').stages.find((x) => x.key === 'distribute').t;
  runUntil(s, tg + 10);
  s.placeOrder({ symbol: 'OBEN', side: 'BUY', type: 'MARKET', qty: 30000 });
  s.runToEnd();
  const sy = s.stock('OBEN').syndicate;
  assert.ok(sy.sold > 0 && sy.wash > 0);
  const rep = buildReport(s);
  assert.ok(rep.flags.some((f) => f.key === 'BOUGHT_DISTRIBUTION'));
  assert.ok(rep.reveal.find((r) => r.id === 'pump_OBEN').syndicate);
  assert.ok(['S', 'A', 'B', 'C', 'D'].includes(rep.scores.grade));
});

test('surveillance flags marking the close', () => {
  const s = mk({ seed: 'mark' });
  runUntil(s, 14 * 60 + 25);
  for (let i = 0; i < 6; i++) { s.placeOrder({ symbol: 'QNSH', side: 'BUY', type: 'MARKET', qty: 4000 }); s.step(); }
  s.runToEnd();
  assert.ok(s.surveillance.notices.some((n) => n.key === 'MARKING_THE_CLOSE' || n.key === 'CONCENTRATION'));
});
