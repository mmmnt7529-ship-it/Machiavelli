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
