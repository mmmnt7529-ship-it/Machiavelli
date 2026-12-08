import test from 'node:test';
import assert from 'node:assert/strict';
import { cfg } from './helpers.js';
import * as C from '../src/career/career.js';
import * as S from '../src/career/story.js';
import * as E from '../src/career/events.js';
import * as Gr from '../src/career/groups.js';

const fresh = (seed) => { const k = C.newCareer({ cfg, name: 't', background: 'heir', seed, universe: 'core' }); S.initStory(k); return k; };
function play(k, days, pick = 0) {
  const chosen = [];
  for (let i = 0; i < days; i++) {
    S.morning(k, cfg);
    for (const [t, th] of Object.entries(k.phone.threads)) for (const m of th) if (m.choices && !m.chosen && String(m.choices[0].id).startsWith('ev:')) { const ch = m.choices[(i + pick) % m.choices.length]; S.answer(k, cfg, t, m.id, ch.id); chosen.push(ch.id); }
    C.skipDay(k, cfg); S.evening(k, cfg, {});
  }
  return chosen;
}

test('the event deck has 30+ events with unique ids, known threads and choices', () => {
  assert.ok(E.EVENTS.length >= 30);
  assert.equal(new Set(E.EVENTS.map((e) => e.id)).size, E.EVENTS.length);
  for (const e of E.EVENTS) {
    assert.ok(S.CONTACTS[e.thread], `thread ${e.thread}`);
    assert.ok(e.choices.length >= 2, e.id);
    for (const ch of e.choices) assert.equal(typeof ch.run, 'function');
  }
});

test('each career deals its own deck and resolves delayed consequences', () => {
  const a = fresh('ev-a'), b = fresh('ev-b');
  assert.notDeepEqual(a.events?.order ?? E.initEvents(a).order, E.initEvents(b).order);
  const ca = play(a, 30), cb = play(b, 30);
  assert.ok(ca.length >= 6 && cb.length >= 6, `${ca.length} ${cb.length}`);
  assert.notDeepEqual(ca.slice(0, 5), cb.slice(0, 5));
  for (const k of [a, b]) { assert.ok(k.wallet >= 0); assert.ok(Number.isFinite(C.wealth(k, cfg))); }
});

test('the Ponzi pays once, then collapses', () => {
  const k = fresh('ponzi');
  const api = { post: S.post, nudge: S.nudge };
  E.initEvents(k);
  const w0 = k.wallet;
  E.choose(k, api, 'ev:ponzi:in');
  assert.equal(k.wallet, w0 - 20000);
  k.dayIndex += 3; E.dueEvents(k, api);
  assert.equal(k.wallet, w0 - 18000);
  const msg = k.phone.threads.cousin.at(-1);
  const stay = msg.choices.find((c) => c.id.includes(':sub:stay:'));
  E.choose(k, api, stay.id);
  k.dayIndex += 3; E.dueEvents(k, api);
  assert.equal(k.wallet, w0 - 18000);
  assert.match(k.phone.threads.cousin.at(-1).ar, /اختفى/);
});

test('groups: official group exists, private groups need approval, feeds use real market data', () => {
  const k = fresh('grp');
  play(k, 3);
  Gr.initGroups(k);
  assert.ok(k.groups.joined.official);
  assert.ok(Gr.join(k, 'orbit').pending);
  k.dayIndex++; Gr.initGroups(k);
  assert.ok(k.groups.joined.orbit);
  for (const id of Object.keys(Gr.GROUPS)) {
    const f = Gr.feed(k, id);
    assert.ok(f.length >= 3, id);
    assert.deepEqual(f.map((p) => p.id), Gr.feed(k, id).map((p) => p.id));
  }
  const off = Gr.feed(k, 'official');
  assert.ok(off.some((p) => p.lesson));
  assert.ok(Gr.feed(k, 'lounge').some((p) => p.shot && p.shot.pl < 0));
  assert.ok(Gr.readLesson(k)); assert.ok(!Gr.readLesson(k));
});
