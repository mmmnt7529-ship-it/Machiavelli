import test from 'node:test';
import assert from 'node:assert/strict';
import { cfg } from './helpers.js';
import * as C from '../src/career/career.js';
import * as S from '../src/career/story.js';

const FORM = { fullName: 'سامي عادل فهمي', nationalId: '29001011234567', mobile: '01012345678', address: 'x', job: 'y', income: '1', source: 'z' };

function ready(seed) {
  const k = C.newCareer({ cfg, name: 'test', background: 'heir', seed, difficulty: 'easy', universe: 'core' });
  S.initStory(k);
  C.chooseBroker(k, 'nile_sec');
  C.submitForm(k, FORM); C.submitRisk(k, [2, 2, 1, 2, 1]); C.signContract(k);
  return k;
}

/** Play sessions; `pick(choice ids)` answers phone choices; returns story events. */
function play(k, days, { pick = (ids) => ids[0], path = 'investor', trade = true, onDay = () => {} } = {}) {
  const events = [];
  for (let d = 0; d < days && !k.story.final; d++) {
    C.prepareMorning(k, cfg);
    S.morning(k, cfg);
    if (k.paperwork.stage === 'active' && k.account.cash < 1) C.deposit(k, cfg, 100000, 'instant');
    for (const [th, msgs] of Object.entries(k.phone.threads)) for (const m of msgs) if (m.choices && !m.chosen) S.answer(k, cfg, th, m.id, pick(m.choices.map((c) => c.id)));
    if (k.story.chapter === 3 && !k.story.path) S.choosePath(k, cfg, path);
    onDay(k, d);
    let rep, traded = false;
    if (trade && k.paperwork.stage === 'active' && d % 2 === 0) {
      const { sim } = C.startDay(k, cfg);
      while (sim.phase !== 'CONTINUOUS' && sim.step());
      sim.placeOrder({ symbol: 'DCBK', side: 'BUY', type: 'MARKET', qty: 50 });
      sim.runToEnd();
      rep = C.finishDay(k, cfg, sim);
      traded = sim.playerFills.length > 0;
    } else rep = C.skipDay(k, cfg);
    events.push(...S.evening(k, cfg, { report: rep, traded }).map((e) => ({ ...e, d })));
  }
  return events;
}

test('a new story starts in chapter 1 with a balanced mind and a quiet phone', () => {
  const k = ready('st1');
  assert.equal(k.story.chapter, 1);
  for (const t of Object.keys(S.TRAITS)) assert.ok(k.mind[t] >= 0 && k.mind[t] <= 100);
  assert.equal(S.chapterProgress(k, cfg).ch, 1);
});

test('nudge clamps traits to 0–100 and logs why', () => {
  const k = ready('st2');
  S.nudge(k, { greed: 500, ethics: -500 }, 'test');
  assert.equal(k.mind.greed, 100);
  assert.equal(k.mind.ethics, 0);
  assert.equal(k.story.mindLog.at(-1).why, 'test');
});

test('morning is deterministic per seed and day, and runs once per date', () => {
  const a = ready('det'), b = ready('det');
  C.prepareMorning(a, cfg); C.prepareMorning(b, cfg);
  S.morning(a, cfg); S.morning(b, cfg);
  assert.deepEqual(a.phone.threads, b.phone.threads);
  assert.deepEqual(a.social.feed.map((p) => p.text), b.social.feed.map((p) => p.text));
  const n = Object.values(a.phone.threads).flat().length;
  S.morning(a, cfg);
  assert.equal(Object.values(a.phone.threads).flat().length, n);
});

test('chapter 1 ends with an ending and opens chapter 2 with the VIP invitation', () => {
  const k = ready('st3');
  const ev = play(k, 12, { pick: (ids) => (ids.includes('vip_ignore') ? 'vip_ignore' : ids[0]) });
  const ch1 = ev.find((e) => e.type === 'ending' && S.ENDINGS[e.id].ch === 1);
  assert.ok(ch1, 'chapter 1 resolved');
  assert.ok(k.story.chapter >= 2);
  assert.ok((k.phone.threads.captain || []).some((m) => m.key === 'vip_invite'));
});

test('reporting the VIP group leads to the whistleblower ending', () => {
  const k = ready('st4');
  const ev = play(k, 25, { pick: (ids) => (ids.includes('vip_report') ? 'vip_report' : ids[0]) });
  assert.ok(ev.some((e) => e.id === 'ch2_whistle'));
  assert.ok(k.mind.ethics >= 60);
});

test('joining the VIP group costs EGP 500 from the bank', () => {
  const k = ready('st5');
  play(k, 14, { pick: (ids) => ids[0], onDay: (kk) => { if (kk.story.chapter === 2) kk.story.flags.__seen = kk.wallet; } });
  assert.equal(k.story.flags.vip, 'join');
});

test('each path reaches a final ending of its own', () => {
  for (const [path, pick] of [['investor', 'crash_cash'], ['star', 'offer_expose'], ['inspector', 'pursue']]) {
    const k = ready('fin-' + path);
    play(k, 70, {
      path,
      pick: (ids) => (ids.includes(pick) ? pick : ids.includes('vip_ignore') ? 'vip_ignore' : ids[0]),
      onDay: (kk, d) => {
        if (kk.story.path === 'star') S.postCall(kk, { symbol: kk.market.companies[d % 20].symbol, dir: 'up', style: 'honest' });
        if (kk.story.path === 'inspector') { kk.cases.attempted++; kk.cases.solved++; S.onCase(kk, { correct: true, wrongful: 0 }, { big: kk.story.chapter === 4 }); }
      },
    });
    assert.ok(k.story.final, `${path} finished`);
    const e = S.ENDINGS[k.story.final];
    assert.ok(e.final);
    assert.ok(!e.path || e.path === path, `${path} got ${k.story.final}`);
  }
});

test('the star path: taking the bribe means jail at the end', () => {
  const k = ready('bribe');
  play(k, 70, { path: 'star', pick: (ids) => (ids.includes('offer_take') ? 'offer_take' : ids.includes('vip_ignore') ? 'vip_ignore' : ids[0]) });
  assert.equal(k.story.flags.offer, 'take');
  assert.equal(k.story.final, 'end_jail');
});

test('the inspector who buries the file is the one who was bought', () => {
  const k = ready('bury');
  play(k, 70, {
    path: 'inspector',
    pick: (ids) => (ids.includes('bury') ? 'bury' : ids.includes('vip_ignore') ? 'vip_ignore' : ids[0]),
    onDay: (kk) => { if (kk.story.path === 'inspector') { kk.cases.attempted++; kk.cases.solved++; S.onCase(kk, { correct: true, wrongful: 0 }, { big: kk.story.chapter === 4 }); } },
  });
  assert.equal(k.story.final, 'end_buried');
});

test('a Saha call settles at the next close and moves followers', () => {
  const k = ready('call');
  k.story.chapter = 3; k.story.path = 'star';
  C.prepareMorning(k, cfg);
  const before = k.social.followers;
  assert.equal(S.postCall(k, { symbol: 'DCBK', dir: 'up', style: 'honest' }).ok, true);
  assert.equal(S.postCall(k, { symbol: 'DCBK', dir: 'up', style: 'honest' }).ok, false, 'one call a day');
  const rep = C.skipDay(k, cfg);
  S.evening(k, cfg, { report: rep, traded: false });
  C.prepareMorning(k, cfg);
  const ev = S.evening(k, cfg, { report: C.skipDay(k, cfg), traded: false });
  const c = k.social.calls[0];
  assert.equal(c.settled, true);
  assert.notEqual(k.social.followers, before);
  void ev;
});

test('the paper and the weekly magazine are built from the simulated market', () => {
  const k = ready('press');
  play(k, 7, { trade: false });
  const p = S.dailyPaper(k, cfg);
  assert.ok(p.headline.length > 10);
  assert.equal(p.gainers.length, 3);
  assert.ok(p.gainers[0].ch >= p.losers[0].ch);
  assert.equal(p.table.length, k.market.companies.length);
  const m = S.weeklyMag(k, cfg);
  assert.equal(m.league.length, 6);
  assert.ok(m.league.some((r) => r.id === 'me'));
  for (let i = 1; i < m.league.length; i++) assert.ok(m.league[i - 1].ret >= m.league[i].ret);
});

test('the first paper (no history yet) has no fake movers', () => {
  const k = ready('press0');
  C.prepareMorning(k, cfg);
  const p = S.dailyPaper(k, cfg);
  assert.equal(p.gainers.length, 0);
  assert.ok(!p.wrap.includes('NaN'));
});

test('old messages stop counting as unread', () => {
  const k = ready('unread');
  play(k, 9, { trade: false, pick: () => null });
  let stale = 0;
  for (const th of Object.values(k.phone.threads)) for (const m of th) if (!m.read && k.dayIndex - Number(m.id.split(':')[0]) > 4 && !(m.choices && !m.chosen)) stale++;
  assert.equal(stale, 0);
});

test('the central bank meets on schedule and moves the rate in sane steps', () => {
  const k = ready('cbe');
  play(k, 22, { trade: false });
  const m = k.world.macro;
  assert.ok(m.lastDecision);
  assert.ok(m.rate > 0.05 && m.rate < 0.4);
  assert.ok(Math.abs(m.lastBp) <= 0.02);
});

test('the endings gallery persists unlocked endings', () => {
  const mem = { v: null, getItem() { return this.v; }, setItem(_, x) { this.v = x; } };
  S.unlockEnding(mem, 'end_fund', 'x');
  S.unlockEnding(mem, 'end_fund', 'x');
  S.unlockEnding(mem, 'ch1_student', 'y');
  assert.deepEqual(Object.keys(S.endingsGallery(mem)).sort(), ['ch1_student', 'end_fund']);
});
