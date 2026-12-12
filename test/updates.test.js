import test from 'node:test';
import assert from 'node:assert/strict';
import { cfg } from './helpers.js';
import * as C from '../src/career/career.js';
import * as S from '../src/career/story.js';
import * as A from '../src/career/assets.js';
import * as Fb from '../src/career/fbpage.js';

function fresh(seed) { const k = C.newCareer({ cfg, name: 'test', background: 'heir', seed, universe: 'core' }); S.initStory(k); return k; }

test('wallet P&L tracks money in/out and starts only slightly negative', () => {
  const k = fresh('w1');
  A.initAssets(k);
  A.p2p(k, 'buy', 20000);
  A.cryptoTrade(k, 'buy', 'BTC', 100);
  A.buyGold(k, 'GOLD24', 10);
  const w = A.walletPnl(k);
  assert.ok(w.invested > 20000);
  assert.ok(w.pnl < 0 && w.pct > -0.03, `start loss should be small, got ${w.pct}`);
  const hs = A.holdings(k);
  assert.equal(hs.length, 2);
  for (const h of hs) assert.ok(h.breakeven > 0 && isFinite(h.pnl));
  const sold = A.sellGold(k, 'GOLD24', 10);
  assert.ok(sold.ok);
  assert.ok(A.walletPnl(k).returned > 0);
});

test('wallet can actually make money over time (gold drifts up)', () => {
  let wins = 0;
  for (const seed of ['g1', 'g2', 'g3', 'g4', 'g5', 'g6']) {
    const k = fresh(seed); A.initAssets(k);
    A.buyGold(k, 'GOLD24', 20);
    for (let i = 0; i < 40; i++) { C.skipDay(k, cfg); S.evening(k, cfg, {}); }
    if (A.walletPnl(k).pnl > 0) wins++;
    assert.ok(k.assets.lastMove, 'overnight move is recorded');
  }
  assert.ok(wins >= 3, `expected most gold holders to be up after 40 sessions, got ${wins}/6`);
});

test('daily tasks: three per day, reward once when all done, streak grows', () => {
  const k = fresh('t1');
  const t = C.dailyTasks(k);
  assert.equal(t.list.length, 3);
  assert.equal(new Set(t.list.map((x) => x.id)).size, 3);
  const w0 = k.wallet;
  let last;
  for (const x of t.list) last = C.taskEvent(k, x.id);
  assert.ok(last.all);
  assert.equal(k.wallet, w0 + C.TASK_REWARD.cash);
  assert.equal(C.taskEvent(k, t.list[0].id), null, 'no double credit');
  assert.equal(C.dailyTasks(k).streak, 1);
});

test('new missions exist and complete through state checks', () => {
  const k = fresh('m1'); A.initAssets(k);
  A.buyGold(k, 'GOLD21', 1);
  C.checkMissions(k, cfg);
  assert.ok(k.missions.buy_gold);
  assert.ok(C.MISSIONS.length >= 25);
});

test('facebook page builds posts from the game and handles reactions, quiz, poll and comments', () => {
  const k = fresh('f1');
  C.skipDay(k, cfg); S.evening(k, cfg, {});
  C.skipDay(k, cfg); S.evening(k, cfg, {});
  const posts = Fb.pageMorning(k);
  assert.ok(posts.length >= 4);
  assert.ok(posts.some((p) => p.kind === 'brief'));
  assert.ok(posts.some((p) => p.kind === 'wrap'));
  const q = posts.find((p) => p.quiz);
  const r = Fb.answerQuiz(k, q.id, q.quiz.ok);
  assert.ok(r.ok && r.correct);
  assert.equal(Fb.answerQuiz(k, q.id, 0).ok, false);
  const poll = posts.find((p) => p.poll && p.poll.result == null);
  assert.ok(Fb.vote(k, poll.id, 0).ok);
  const brief = posts.find((p) => p.kind === 'brief');
  assert.ok(Fb.react(k, brief.id, 'love').ok);
  assert.equal(Fb.reactionTotals(k, brief).mine, 'love');
  assert.ok(Fb.comment(k, brief.id, 'b1').ok);
  assert.equal(Fb.pageMorning(k), k.fb.posts, 'built once per day');
});

test('mentor chat: Nadine asks and answers', () => {
  const k = fresh('n1');
  C.skipDay(k, cfg); S.evening(k, cfg, {});
  S.morning(k, cfg);
  const th = k.phone.threads.nadine || [];
  const q = th.find((m) => m.choices);
  assert.ok(q, 'Nadine posts on day 1');
  const ev = S.answer(k, cfg, 'nadine', q.id, q.choices[S.NADINE[0].ok].id);
  assert.ok(ev.some((e) => e.type === 'mentor'));
});

import * as Pk from '../src/career/picks.js';
test('weekly page code: right code pays once per week, wrong code fails', () => {
  const k = fresh('c1');
  const now = new Date('2026-12-13T10:00:00');
  const code = Fb.weekCode(Fb.weekKey(now));
  assert.match(code, /^MK-[A-Z2-9]{5}$/);
  const w0 = k.wallet;
  assert.equal(Fb.redeemCode(k, 'MK-NOPE1', now).ok, false);
  assert.ok(Fb.redeemCode(k, code.toLowerCase(), now).ok);
  assert.equal(k.wallet, w0 + Fb.CODE_REWARD);
  assert.equal(Fb.redeemCode(k, code, now).reason, 'USED');
  assert.notEqual(Fb.weekCode('2026-W51'), Fb.weekCode('2026-W52'));
});

test('sector rotation moves the hot sector up and the desk keeps a record', () => {
  const k = fresh('r1');
  let hot = 0, n = 0;
  for (let i = 0; i < 8; i++) {
    C.prepareMorning(k, cfg); Pk.deskMorning(k);
    const rot = k.market.rotation, before = Object.fromEntries(k.market.companies.map((c) => [c.symbol, c.price]));
    assert.equal(Pk.deskMorning(k).list.length, 3);
    C.skipDay(k, cfg); S.evening(k, cfg, {});
    for (const c of k.market.companies) if (c.sector === rot.hot) { hot += c.price / before[c.symbol] - 1; n++; }
  }
  assert.ok(hot / n > 0.01, `hot sector should rise on its day, got ${hot / n}`);
  assert.ok(Pk.trackRecord(k).closed + Pk.trackRecord(k).open > 0);
});

test('honour rewards: open first, wait, then claim once per period', () => {
  const k = fresh('h1');
  const t0 = new Date('2026-12-13T10:00:00');
  assert.equal(Fb.honorClaim(k, 'like', t0).reason, 'OPEN');
  Fb.honorOpen(k, 'like', t0);
  assert.equal(Fb.honorClaim(k, 'like', new Date(t0.getTime() + 2000)).reason, 'WAIT');
  const w0 = k.wallet;
  assert.ok(Fb.honorClaim(k, 'like', new Date(t0.getTime() + 9000)).ok);
  assert.equal(k.wallet, w0 + Fb.HONOR.like.amount);
  Fb.honorOpen(k, 'like', t0);
  assert.equal(Fb.honorClaim(k, 'like', new Date(t0.getTime() + 60000)).reason, 'DONE');
});
