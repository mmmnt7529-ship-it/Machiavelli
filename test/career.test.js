import test from 'node:test';
import assert from 'node:assert/strict';
import { cfg } from './helpers.js';
import * as C from '../src/career/career.js';
import { generateCase, gradeCase, CASE_TYPES } from '../src/career/detective.js';
import { dossier } from '../src/content/financials.js';
import { ALL_COMPANIES } from '../src/content/companies.js';
import { Account } from '../src/engine/account.js';

const FORM = { fullName: 'سامي عادل فهمي', nationalId: '29001011234567', mobile: '01012345678', address: 'x', job: 'y', income: '1', source: 'z' };

function openAccount(seed = 't1') {
  const k = C.newCareer({ cfg, name: 'test', background: 'heir', seed, universe: 'core' });
  C.chooseBroker(k, 'nile_sec');
  return k;
}

test('paperwork validates national ID and mobile', () => {
  const k = openAccount();
  assert.equal(C.submitForm(k, { ...FORM, nationalId: '123' }).ok, false);
  assert.equal(C.submitForm(k, { ...FORM, mobile: '0999' }).ok, false);
  assert.equal(C.submitForm(k, FORM).ok, true);
});

test('investor code arrives next trading day; deposits and a traded day keep cash consistent', () => {
  const k = openAccount('t2');
  C.submitForm(k, FORM); C.submitRisk(k, [2, 2, 1, 2, 1]); C.signContract(k);
  assert.equal(C.accountReady(k), false);
  C.skipDay(k, cfg);
  C.prepareMorning(k, cfg);
  assert.ok(C.accountReady(k));
  assert.ok(C.deposit(k, cfg, 100000, 'instant').ok);
  const { sim } = C.startDay(k, cfg);
  while (sim.phase !== 'CONTINUOUS' && sim.step());
  const sym = [...sim.stocks.keys()][3];
  assert.equal(sim.placeOrder({ symbol: sym, side: 'BUY', type: 'MARKET', qty: 100 }).ok, true);
  sim.runToEnd();
  const rep = C.finishDay(k, cfg, sim);
  assert.ok(rep.summary);
  assert.ok(Object.keys(k.account.positions).length >= 1);
  const w0 = C.wealth(k, cfg);
  assert.ok(w0 > 200000 && w0 < 300000, `wealth ${w0}`);
  for (let i = 0; i < 6; i++) C.skipDay(k, cfg);
  assert.ok(Number.isFinite(C.wealth(k, cfg)));
  // the save survives JSON round-trip and re-hydrates into an Account
  const j = JSON.parse(JSON.stringify(k));
  const acc = Account.fromJSON(j.account, cfg);
  assert.equal(Math.round(acc.cash), Math.round(k.account.cash));
});

test('day plan is deterministic per career seed and date', () => {
  const a = openAccount('same'), b = openAccount('same');
  assert.deepEqual(C.dayPlan(a), C.dayPlan(b));
});

test('company dossiers balance and match headline EPS', () => {
  for (const c of ALL_COMPANIES) {
    const d = dossier(c);
    const last = d.statements.at(-1);
    assert.ok(Math.abs(last.eps - c.fundamentals.eps) < 0.02, `${c.symbol} eps`);
    if (!d.bank) {
      const liab = last.payables + last.debt + last.otherLiabilities;
      assert.ok(Math.abs(last.totalAssets - liab - last.equity) / last.totalAssets < 1e-6, `${c.symbol} balance`);
    }
  }
});

for (const type of Object.keys(CASE_TYPES)) {
  test(`detective case ${type}: perfect answer scores 100, false accusation does not`, () => {
    const f = generateCase({ cfg, seed: 'tc-' + type, type });
    assert.equal(f.truth.type, type);
    const codes = new Set(f.files.map((x) => x.code));
    for (const cu of f.truth.culprits) assert.ok(codes.has(cu), 'culprit is in the file list');
    const g = gradeCase(f, { type, suspects: f.truth.culprits, evidence: f.truth.evidence, sanction: f.truth.sanction });
    assert.equal(g.score, 100);
    assert.equal(g.correct, true);
    const innocent = f.files.find((x) => !f.truth.culprits.includes(x.code));
    const bad = gradeCase(f, { type: type === 'false_alarm' ? 'pump_dump' : 'false_alarm', suspects: innocent ? [innocent.code] : [], evidence: [], sanction: 'none' });
    assert.ok(bad.score < 60 && !bad.correct);
  });
}
