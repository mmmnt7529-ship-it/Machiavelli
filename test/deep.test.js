import test from 'node:test';
import assert from 'node:assert/strict';
import { cfg } from './helpers.js';
import * as C from '../src/career/career.js';
import * as S from '../src/career/story.js';
import * as D from '../src/career/deep.js';

const fresh = (difficulty = 'normal', seed = 'deep1', universe = 'core') => C.newCareer({ cfg, name: 't', background: 'heir', seed, difficulty, universe });

test('indicators: SMA, EMA, RSI and Bollinger on known series', () => {
  assert.deepEqual(D.sma([1, 2, 3, 4, 5], 3), [null, null, 2, 3, 4]);
  const up = Array.from({ length: 30 }, (_, i) => 10 + i);
  assert.equal(D.rsi(up).at(-1), 100);
  const down = up.slice().reverse();
  assert.ok(D.rsi(down).at(-1) < 1);
  const flat = new Array(25).fill(7);
  const b = D.bollinger(flat);
  assert.equal(b.up.at(-1), 7); assert.equal(b.lo.at(-1), 7);
  const e = D.ema(up, 5);
  assert.ok(e.at(-1) < up.at(-1) && e.at(-1) > up.at(-6));
  const m = D.macd(up);
  assert.ok(m.line.at(-1) > 0);
});

test('the full market has 256 unique, branded companies with consistent data', () => {
  const k = fresh('normal', 'u1', 'full');
  const cs = k.market.companies;
  assert.equal(cs.length, 256);
  assert.equal(new Set(cs.map((c) => c.symbol)).size, 256);
  assert.equal(new Set(cs.map((c) => c.name_ar)).size, 256);
  for (const c of cs) {
    assert.match(c.symbol, /^[A-Z]{4}$/);
    assert.ok(c.color && c.nick_ar, c.symbol);
    assert.ok(c.price > 0 && c.shares > 0 && c.liquidity >= 1);
    assert.ok(D.profile(c, cs).activity);
  }
});

test('backfill is deterministic, ends at the price and keeps high ≥ open/close ≥ low', () => {
  const k = fresh();
  for (const c of k.market.companies) {
    const bars = D.barsOf(k, c.symbol);
    assert.equal(bars.length, 160);
    assert.equal(bars.at(-1).c, c.price);
    for (const b of bars) { assert.ok(b.h >= Math.max(b.o, b.c) - 1e-9, `${c.symbol} high`); assert.ok(b.l <= Math.min(b.o, b.c) + 1e-9, `${c.symbol} low`); assert.ok(b.v > 0); }
  }
  const k2 = fresh();
  assert.deepEqual(D.barsOf(k2, 'DCBK'), D.barsOf(k, 'DCBK'));
});

test('a played session appends a real OHLC bar', () => {
  const k = fresh();
  C.skipDay(k, cfg);
  const c = k.market.companies[0], bars = D.barsOf(k, c.symbol);
  assert.equal(k.market.ohlc[c.symbol].length, 1);
  assert.equal(bars.length, 161);
  assert.equal(bars.at(-1).c, c.price);
  assert.equal(bars.at(-1).t, bars.at(-2).t + 1);
});

test('technical reading is complete for every stock', () => {
  const k = fresh();
  for (const c of k.market.companies) {
    const t = D.technical(k, c.symbol);
    assert.ok(['up', 'down', 'side'].includes(t.trend));
    assert.ok(t.last.rsi >= 0 && t.last.rsi <= 100);
    assert.ok(t.last.atr > 0);
    assert.ok(t.signals.length >= 2);
    assert.ok(t.stop < t.price);
  }
});

test('every company has a profile; illiquid ones have a market maker', () => {
  const k = fresh(), cs = k.market.companies;
  for (const c of cs) {
    const p = D.profile(c, cs);
    assert.ok(p.activity.length > 20, c.symbol);
    assert.ok(Math.abs(p.segments.reduce((s, x) => s + x.share, 0) - 1) < 1e-9);
    assert.ok(p.ir.name && p.ir.email.includes(c.symbol.toLowerCase()));
    if ((c.liquidity || 3) < 7) assert.ok(p.mm && p.mm.maxSpread > 0, c.symbol);
    else assert.equal(p.mm, null);
  }
});

test('valuation produces a finite fair-value range', () => {
  const k = fresh(), cs = k.market.companies;
  let ranged = 0;
  for (const c of cs) {
    const v = D.valuation(c, cs);
    for (const m of v.methods) assert.ok(isFinite(m.value), `${c.symbol} ${m.id}`);
    if (v.range) { ranged++; assert.ok(v.range.lo <= v.range.mid && v.range.mid <= v.range.hi); }
  }
  assert.ok(ranged >= cs.length * 0.8);
  // a higher discount rate lowers the DCF
  const c = cs.find((x) => D.valuation(x, cs).dcf?.perShare > 0);
  assert.ok(D.valuation(c, cs, { k: 0.35 }).dcf.perShare < D.valuation(c, cs, { k: 0.25 }).dcf.perShare);
});

test('exams: generated from the data, graded, gated in order, fee and once a session', () => {
  const k = fresh();
  assert.equal(D.canTakeExam(k, 2).reason, 'PREV');
  for (let L = 1; L <= 5; L++) {
    const e = D.makeExam(k, L, 'x');
    assert.equal(e.questions.length, D.EXAMS[L].n, `level ${L}`);
    for (const q of e.questions) { assert.ok(q.a.length >= 3); assert.ok(q.ok >= 0 && q.ok < q.a.length); assert.equal(new Set(q.a).size, q.a.length, q.q); }
  }
  const e1 = D.makeExam(k, 1, 'y');
  const bad = D.gradeExam(k, e1, e1.questions.map((q) => (q.ok + 1) % q.a.length));
  assert.equal(bad.passed, false);
  assert.equal(D.canTakeExam(k, 1).reason, 'TODAY');
  C.skipDay(k, cfg);
  const good = D.gradeExam(k, e1, e1.questions.map((q) => q.ok));
  assert.equal(good.passed, true); assert.equal(good.first, true);
  assert.equal(D.examLevel(k), 1);
  assert.equal(D.canTakeExam(k, 1).reason, 'DONE');
  k.wallet = 10;
  assert.equal(D.canTakeExam(k, 2).reason, 'FEE');
  assert.ok(D.passMark({ difficulty: 'legend' }, 5) > D.passMark({ difficulty: 'easy' }, 5));
});

test('badges are awarded once with XP', () => {
  const k = fresh();
  k.exams[1] = { passed: true };
  const xp = k.xp;
  const got = D.checkBadges(k, C.wealth(k, cfg));
  assert.ok(got.some((b) => b.id === 'exam1'));
  assert.ok(k.xp > xp);
  assert.equal(D.checkBadges(k, C.wealth(k, cfg)).length, 0);
});

test('difficulty scales the wallet, chapter length and goals; big endings need licences', () => {
  const e = fresh('easy'), n = fresh('normal'), l = fresh('legend');
  assert.ok(e.wallet > n.wallet && n.wallet > l.wallet);
  assert.ok(S.rules(n).len[5] > S.rules(e).len[5]);
  assert.ok(S.rules(l).g5.investor > S.rules(n).g5.investor);
  assert.equal(S.examGate(n, 'end_fund'), 4);
  assert.equal(S.examGate(e, 'end_fund'), 0);
  n.exams = { 1: { passed: true }, 2: { passed: true }, 3: { passed: true }, 4: { passed: true } };
  assert.equal(S.examGate(n, 'end_fund'), 0);
});
