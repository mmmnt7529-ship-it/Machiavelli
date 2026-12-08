// Company dossiers: three years of financial statements, a debt schedule, shareholders, the board,
// the disclosure history, ratios with plain-language explanations, and red/green flags.
//
// Everything is generated deterministically from the company's seed so a stock always has the same
// "papers", and the numbers are internally consistent:
//   • latest-year EPS, BVPS and DPS match companies.js exactly;
//   • assets = liabilities + equity every year;
//   • interest expense = Σ facility × rate from the debt schedule;
//   • equity(t) = equity(t−1) + net income(t) − dividends paid(t);
//   • cash(t) = cash(t−1) + CFO − capex − dividends + net borrowing (+ a small "other" line).
// The hidden fair value leaks into the papers only the way it does in reality: overvalued names tend
// to show weak cash conversion, rising receivables, FX-mismatched debt and auditor remarks.
// All companies, banks, people and auditors here are fictional.

import { RNG } from '../engine/rng.js';
import { personName } from './names.js';
import { ENTITIES } from './personas.js';

export const CORP_TAX = 0.225; // verify_against_current_EGX_FRA_rules: corporate income tax rate
export const FISCAL_YEARS = [2023, 2024, 2025];
const M = 1e6;

const SECTOR = {
  banks: { bank: true },
  financials: { gm: 0.62, margin: 0.24, da: 0.02, capex: 0.03, rec: 70, inv: 0, pay: 40, growth: [0.18, 0.4] },
  real_estate: { gm: 0.4, margin: 0.2, da: 0.01, capex: 0.02, rec: 260, inv: 700, pay: 120, growth: [0.2, 0.55] },
  fertilizers: { gm: 0.44, margin: 0.3, da: 0.06, capex: 0.05, rec: 35, inv: 40, pay: 45, growth: [0.05, 0.6] },
  tobacco: { gm: 0.28, margin: 0.14, da: 0.02, capex: 0.02, rec: 15, inv: 90, pay: 30, growth: [0.15, 0.35] },
  telecom: { gm: 0.56, margin: 0.12, da: 0.16, capex: 0.18, rec: 50, inv: 10, pay: 90, growth: [0.18, 0.35] },
  basic_resources: { gm: 0.17, margin: 0.07, da: 0.04, capex: 0.04, rec: 30, inv: 120, pay: 60, growth: [-0.05, 0.5] },
  building: { gm: 0.26, margin: 0.12, da: 0.05, capex: 0.03, rec: 40, inv: 60, pay: 60, growth: [0.1, 0.45] },
  chemicals: { gm: 0.3, margin: 0.17, da: 0.06, capex: 0.04, rec: 45, inv: 60, pay: 50, growth: [0.0, 0.5] },
  food: { gm: 0.27, margin: 0.08, da: 0.03, capex: 0.04, rec: 30, inv: 70, pay: 50, growth: [0.2, 0.4] },
  transport: { gm: 0.36, margin: 0.2, da: 0.08, capex: 0.07, rec: 55, inv: 5, pay: 40, growth: [0.05, 0.5] },
  healthcare: { gm: 0.42, margin: 0.1, da: 0.05, capex: 0.06, rec: 75, inv: 80, pay: 70, growth: [0.15, 0.35] },
  industrials: { gm: 0.14, margin: 0.06, da: 0.05, capex: 0.02, rec: 160, inv: 220, pay: 140, growth: [-0.15, 0.15] },
  textiles: { gm: 0.08, margin: 0.03, da: 0.06, capex: 0.01, rec: 120, inv: 200, pay: 150, growth: [-0.1, 0.12] },
  construction: { gm: 0.14, margin: 0.06, da: 0.03, capex: 0.03, rec: 110, inv: 30, pay: 130, growth: [0.15, 0.5] },
  tech: { gm: 0.5, margin: 0.06, da: 0.08, capex: 0.1, rec: 40, inv: 0, pay: 60, growth: [0.3, 0.55] },
  insurance: { gm: 0.3, margin: 0.16, da: 0.01, capex: 0.01, rec: 60, inv: 0, pay: 30, growth: [0.15, 0.35] },
  education: { gm: 0.52, margin: 0.3, da: 0.07, capex: 0.12, rec: 20, inv: 0, pay: 30, growth: [0.18, 0.35] },
  tourism: { gm: 0.45, margin: 0.2, da: 0.09, capex: 0.08, rec: 30, inv: 10, pay: 45, growth: [0.1, 0.6] },
  energy: { gm: 0.33, margin: 0.15, da: 0.1, capex: 0.12, rec: 70, inv: 30, pay: 60, growth: [0.0, 0.5] },
  retail: { gm: 0.24, margin: 0.06, da: 0.03, capex: 0.04, rec: 8, inv: 60, pay: 70, growth: [0.2, 0.4] },
};

export const LENDERS = ['بنك الدلتا التجاري', 'بنك آمون الإسلامي', 'مصرف المنارة', 'بنك النخيل', 'بنك الصعيد الوطني', 'مصرف الواحات الدولي'];
const AUDITORS = ['مكتب الشناوي وشركاه — محاسبون قانونيون', 'مكتب النيل للمراجعة (عضو شبكة دولية)', 'مكتب فهمي والبدري للمراجعة', 'مكتب الصيرفي — محاسبون قانونيون'];
const CBE_RATE = 0.24; // policy-rate anchor for loan pricing — verify_against_current_EGX_FRA_rules
const USD_RATE = 0.075;

const r0 = (x) => Math.round(x);

/** Build (and cache) the full dossier of a company. */
const CACHE = new Map();
export function dossier(c) {
  const key = c.symbol;
  if (CACHE.has(key)) return CACHE.get(key);
  const d = buildDossier(c);
  CACHE.set(key, d);
  return d;
}

function buildDossier(c) {
  const rng = new RNG('dossier:' + c.symbol);
  const f = c.fundamentals;
  const sec = SECTOR[c.sector] || SECTOR.industrials;
  const quality = c.fairValue / c.price - 1; // hidden; >0 undervalued, <0 overvalued
  const weak = quality < -0.08;
  const par = c.price >= 3 ? 1 : 0.1;
  const paidCapital = c.shares * par;

  const years = sec.bank ? bankStatements(c, rng) : corporateStatements(c, rng, sec, weak);
  const debt = sec.bank ? [] : years.debtSchedule;
  delete years.debtSchedule;

  // --------------------------------------------------- ownership & board
  const founderFamily = rng.pick(['الشناوي', 'البدري', 'السيوفي', 'الدسوقي', 'رضوان', 'الجمال', 'نصار', 'الطوخي', 'قنديل', 'الزيات', 'المهدي', 'الحلواني']);
  const holders = [];
  const ff = c.freeFloat;
  let rest = 1 - ff;
  const big = rest * rng.range(0.55, 0.8);
  holders.push({ name_ar: `شركة ${founderFamily} القابضة للاستثمار`, pct: big, type: 'founder' });
  rest -= big;
  if (rest > 0.02) {
    const who = c.mix.arab > 0.12 ? ENTITIES.gulf_fund.name_ar : rng.pick(['صندوق النيل السيادي', 'هيئة الأوقاف للاستثمار', 'شركة التأمين الحكومية القابضة']);
    holders.push({ name_ar: who, pct: rest * 0.7, type: c.mix.arab > 0.12 ? 'arab' : 'state' });
    holders.push({ name_ar: 'أعضاء مجلس الإدارة والمديرون', pct: rest * 0.3, type: 'insiders' });
  }
  holders.push({ name_ar: 'أسهم حرة التداول (الجمهور)', pct: ff, type: 'float' });

  const chair = personName(rng, { family: founderFamily });
  const ceo = personName(rng);
  const cfo = personName(rng, { female: rng.chance(0.4) });
  const board = [
    { role_ar: 'رئيس مجلس الإدارة (غير تنفيذي)', ...chair, holdsPct: rng.range(0.002, 0.02) },
    { role_ar: 'العضو المنتدب والرئيس التنفيذي', ...ceo, holdsPct: rng.range(0.0005, 0.006) },
    { role_ar: 'عضو مجلس — ممثل المساهم الرئيسي', ...personName(rng, { family: founderFamily }), holdsPct: 0 },
    { role_ar: 'عضو مستقل', ...personName(rng, { female: rng.chance(0.35) }), holdsPct: 0 },
    { role_ar: 'عضو مستقل', ...personName(rng), holdsPct: 0 },
  ];
  const mgmt = [{ role_ar: 'المدير المالي', ...cfo }, { role_ar: 'مدير علاقات المستثمرين', ...personName(rng, { female: rng.chance(0.5) }) }];

  // --------------------------------------------------- disclosures history
  const L = years.list[2];
  const disclosures = [];
  disclosures.push({ date: '2025-03-12', kind: 'results', title_ar: `القوائم المالية السنوية ${FISCAL_YEARS[2] - 1}`, body_ar: `صافي ربح ${fmtM(years.list[1].netIncome)} مليون جنيه.` });
  disclosures.push({ date: '2025-04-20', kind: 'agm', title_ar: 'دعوة الجمعية العامة العادية', body_ar: `اعتماد القوائم وتوزيع ${f.dps ? f.dps.toFixed(2) + ' جنيه للسهم' : 'لا توزيعات'}.` });
  if (weak && rng.chance(0.7)) disclosures.push({ date: '2025-08-17', kind: 'late', title_ar: 'خطاب البورصة: تأخر نشر القوائم الربع سنوية', body_ar: 'الشركة لم تنشر قوائم الربع الثاني في الموعد — إنذار بالشطب المؤقت حال الاستمرار.' });
  if (debt.some((d) => d.restructured)) disclosures.push({ date: '2025-10-02', kind: 'debt', title_ar: 'قرار مجلس: التفاوض على إعادة جدولة مديونيات بنكية', body_ar: 'المجلس فوّض الرئيس التنفيذي بالتفاوض مع البنوك الدائنة على مد آجال السداد.' });
  if (rng.chance(0.4)) disclosures.push({ date: '2025-06-30', kind: 'board', title_ar: 'قرار مجلس: تأسيس شركة تابعة', body_ar: 'تأسيس شركة تابعة مملوكة بنسبة ٩٩٪ لنشاط مكمل.' });
  disclosures.push({ date: '2025-11-13', kind: 'results', title_ar: 'نتائج أعمال تسعة أشهر', body_ar: `صافي ربح ${fmtM(L.netIncome * 0.74)} مليون جنيه على أساس مجمع.` });
  disclosures.sort((a, b) => (a.date < b.date ? 1 : -1));

  const auditor = rng.pick(AUDITORS);
  const accumulatedLosses = !sec.bank && L.equity < paidCapital;
  const auditorOpinion = accumulatedLosses || quality < -0.25
    ? { kind: 'emphasis', text_ar: 'مع لفت الانتباه: وجود شك جوهري في قدرة الشركة على الاستمرار — الخسائر المتراكمة تجاوزت نصف رأس المال المصدر، والالتزامات المتداولة أكبر من الأصول المتداولة.' }
    : weak && rng.chance(0.6)
      ? { kind: 'qualified', text_ar: 'رأي متحفظ: لم نتمكن من الحصول على أدلة كافية بشأن تحصيل أرصدة عملاء متأخرة بقيمة جوهرية.' }
      : { kind: 'clean', text_ar: 'رأي نظيف: القوائم تعبر بعدالة ووضوح في جميع جوانبها الهامة عن المركز المالي.' };

  const d = { symbol: c.symbol, bank: !!sec.bank, years: FISCAL_YEARS, statements: years.list, debt, holders, board, mgmt, disclosures, auditor, auditorOpinion, paidCapital, par, accumulatedLosses };
  return d;
}

// ------------------------------------------------------------------- corporate template
function corporateStatements(c, rng, sec, weak) {
  const f = c.fundamentals;
  const shares = c.shares;
  const ni2 = f.eps * shares;
  const eq2 = f.bvps * shares;
  const marginSign = ni2 >= 0 ? 1 : -1;
  const margin = Math.abs(sec.margin) * rng.range(0.85, 1.15);
  const rev2 = Math.abs(ni2) / (marginSign > 0 ? margin : Math.max(0.02, margin * 0.5));
  const g1 = rng.range(...sec.growth), g0 = rng.range(...sec.growth);
  const revs = [rev2 / (1 + g1) / (1 + g0), rev2 / (1 + g1), rev2];

  // debt
  const nde = f.netDebtToEquity ?? 0;
  const cash2 = Math.max(rev2 * rng.range(0.05, 0.14), nde < 0 ? -nde * eq2 + rev2 * 0.03 : 0);
  const debt2 = Math.max(0, nde * eq2 + cash2);
  const usdShare = Math.min(0.9, Math.max(0, (c.fx < -0.3 ? 0.55 : 0) + f.revenueUsdPct * 0.8 + (weak ? 0.15 : 0)));
  const debtSchedule = makeDebtSchedule(rng, debt2, usdShare, weak && nde > 1.2, c);
  const rate = debt2 > 0 ? debtSchedule.reduce((s, d) => s + d.amount * d.rate, 0) / debt2 : 0;

  // walk equity/debt/cash backwards
  const ni = [0, 0, ni2];
  const marginNoise = [rng.range(0.75, 1.15), rng.range(0.85, 1.12)];
  for (let i = 0; i < 2; i++) ni[i] = (ni2 / rev2) * revs[i] * marginNoise[i] * (weak && ni2 > 0 ? rng.range(1.0, 1.25) : 1);
  const dps = [f.dps * rng.range(0.6, 0.95), f.dps * rng.range(0.8, 1.0), f.dps];
  const divPaid = [dps[0] * shares * 0.95, dps[0] * shares, dps[1] * shares]; // paid in year t = prior year's declared DPS
  const eq = [0, 0, eq2];
  eq[1] = eq2 - ni[2] + divPaid[2];
  eq[0] = eq[1] - ni[1] + divPaid[1];
  const debtPath = [debt2 * rng.range(0.6, 1.05), debt2 * rng.range(0.8, 1.05), debt2];

  const list = [];
  let prevWC = null, prevCash = null;
  for (let i = 0; i < 3; i++) {
    const rev = revs[i];
    const da = rev * sec.da * rng.range(0.85, 1.15);
    const interest = debtPath[i] * rate;
    const cashI = i === 2 ? cash2 : cash2 * rng.range(0.6, 1.1);
    const interestIncome = cashI * 0.16;
    const pbt = ni[i] >= 0 ? ni[i] / (1 - CORP_TAX) : ni[i];
    const tax = pbt - ni[i];
    const ebit = pbt + interest - interestIncome;
    const ebitda = ebit + da;
    let gp = rev * sec.gm;
    if (gp < ebitda + rev * 0.04) gp = ebitda + rev * 0.04;
    const sga = gp - ebitda;
    const cogs = rev - gp;
    // working capital — weak companies let receivables balloon
    const recDays = sec.rec * (weak ? [0.85, 1.05, 1.35][i] : rng.range(0.9, 1.1));
    const rec = rev * recDays / 365, inv = cogs * sec.inv / 365, pay = cogs * sec.pay / 365;
    const wc = rec + inv - pay;
    const otherLiab = rev * 0.06;
    const fixed0 = eq[i] + debtPath[i] + pay + otherLiab - cashI - rec - inv;
    const fixed = Math.max(rev * 0.12, fixed0);
    const otherLiabAdj = otherLiab + (fixed - fixed0);
    const totalAssets = cashI + rec + inv + fixed;
    const curAssets = cashI + rec + inv;
    const shortDebt = debtPath[i] * (debtSchedule.length ? debtSchedule.filter((d) => d.short).reduce((s, d) => s + d.amount, 0) / Math.max(1, debt2) : 0);
    const curLiab = pay + shortDebt + otherLiabAdj * 0.5;
    const dWC = prevWC == null ? wc * 0.12 : wc - prevWC;
    const cfo = ni[i] + da - dWC;
    const capex = rev * sec.capex * rng.range(0.8, 1.3);
    const netBorrow = i === 0 ? debtPath[0] * 0.05 : debtPath[i] - debtPath[i - 1];
    const other = prevCash == null ? 0 : cashI - prevCash - (cfo - capex - divPaid[i] + netBorrow);
    list.push({
      year: FISCAL_YEARS[i], revenue: rev, cogs, grossProfit: gp, sga, ebitda, da, ebit, interest, interestIncome, pbt, tax, netIncome: ni[i],
      eps: ni[i] / shares, dps: dps[i],
      cash: cashI, receivables: rec, inventory: inv, fixedAssets: fixed, totalAssets, currentAssets: curAssets,
      payables: pay, debt: debtPath[i], shortDebt, otherLiabilities: otherLiabAdj, currentLiabilities: curLiab, equity: eq[i],
      cfo, capex, fcf: cfo - capex, dividendsPaid: divPaid[i], netBorrowing: netBorrow, otherCash: other,
    });
    prevWC = wc; prevCash = cashI;
  }
  return { list, debtSchedule };
}

function makeDebtSchedule(rng, total, usdShare, distressed, c) {
  if (total < 1) return [];
  const out = [];
  const usd = total * usdShare;
  const egp = total - usd;
  const lender = () => rng.pick(LENDERS);
  if (egp > 0) {
    const od = egp * rng.range(0.25, 0.5);
    out.push({ kind_ar: 'تسهيلات حد جاري مدين', lender: lender(), currency: 'EGP', amount: od, rate: CBE_RATE + rng.range(0.005, 0.02), maturity: 2026, short: true, secured_ar: 'بضمان المخزون' });
    const tl = egp - od;
    if (tl > 0) out.push({ kind_ar: c.shares > 1.5e9 && rng.chance(0.4) ? 'سندات توريق / صكوك' : 'قرض متوسط الأجل', lender: lender(), currency: 'EGP', amount: tl, rate: CBE_RATE + rng.range(0.01, 0.03), maturity: rng.int(2027, 2031), short: false, secured_ar: rng.pick(['رهن تجاري على الأصول', 'بضمان التدفقات', 'بدون ضمانات عينية']) });
  }
  if (usd > 0) out.push({ kind_ar: 'قرض مشترك بالدولار', lender: 'تحالف بقيادة ' + lender(), currency: 'USD', amount: usd, rate: USD_RATE + rng.range(0.005, 0.025), maturity: rng.int(2027, 2030), short: false, secured_ar: 'رهن عقاري على المصنع' });
  if (distressed) for (const d of out) { d.restructured = true; d.overdue = d.short; }
  return out;
}

// ------------------------------------------------------------------- bank template
function bankStatements(c, rng) {
  const f = c.fundamentals;
  const shares = c.shares;
  const ni2 = f.eps * shares, eq2 = f.bvps * shares;
  const g = [rng.range(0.25, 0.45), rng.range(0.25, 0.45)];
  const nis = [ni2 / (1 + g[1]) / (1 + g[0]), ni2 / (1 + g[1]), ni2];
  const dps = [f.dps * 0.7, f.dps * 0.85, f.dps];
  const eq = [0, 0, eq2];
  eq[1] = eq2 - nis[2] + dps[1] * shares;
  eq[0] = eq[1] - nis[1] + dps[0] * shares;
  const list = [];
  for (let i = 0; i < 3; i++) {
    const ni = nis[i];
    const pbt = ni / (1 - CORP_TAX);
    const assets = eq[i] * rng.range(8.5, 10.5);
    const loans = assets * rng.range(0.32, 0.42);
    const tbills = assets * rng.range(0.35, 0.45);
    const deposits = assets * rng.range(0.78, 0.84);
    const nii = pbt * rng.range(1.55, 1.75);
    const fees = nii * rng.range(0.12, 0.2);
    const provisions = loans * rng.range(0.01, 0.025);
    const opex = nii + fees - provisions - pbt;
    list.push({
      year: FISCAL_YEARS[i], netInterestIncome: nii, feeIncome: fees, operatingIncome: nii + fees, opex, provisions, pbt, tax: pbt - ni, netIncome: ni,
      eps: ni / shares, dps: dps[i], totalAssets: assets, loans, tbills, deposits, equity: eq[i],
      npl: rng.range(0.025, 0.05), car: rng.range(0.17, 0.22), costIncome: opex / (nii + fees), loansToDeposits: loans / deposits,
    });
  }
  return { list, debtSchedule: [] };
}

// ------------------------------------------------------------------- ratios & flags
/** Ratios at the given market price (EGP). */
export function ratios(c, d, price) {
  const L = d.statements[2], P = d.statements[1];
  const mcap = price * c.shares;
  const r = { price, mcap };
  r.pe = L.netIncome > 0 ? mcap / L.netIncome : null;
  r.pb = mcap / L.equity;
  r.dy = (c.fundamentals.dps || 0) / price;
  r.roe = L.netIncome / ((L.equity + P.equity) / 2);
  if (d.bank) {
    r.costIncome = L.costIncome; r.npl = L.npl; r.car = L.car; r.ltd = L.loansToDeposits;
    r.growth = L.netIncome / P.netIncome - 1;
    return r;
  }
  const netDebt = L.debt - L.cash;
  r.netDebt = netDebt;
  r.ev = mcap + netDebt;
  r.evEbitda = L.ebitda > 0 ? r.ev / L.ebitda : null;
  r.de = L.debt / L.equity;
  r.nde = netDebt / L.equity;
  r.current = L.currentAssets / L.currentLiabilities;
  r.coverage = L.interest > 0 ? L.ebit / L.interest : null;
  r.fcfYield = L.fcf / mcap;
  r.netMargin = L.netIncome / L.revenue;
  r.growth = L.revenue / P.revenue - 1;
  r.recGrowth = L.receivables / P.receivables - 1;
  r.cashConversion = L.netIncome > 0 ? L.cfo / L.netIncome : null;
  r.usdDebtShare = L.debt > 0 ? d.debt.filter((x) => x.currency === 'USD').reduce((s, x) => s + x.amount, 0) / L.debt : 0;
  return r;
}

/** Plain-language red and green flags, the way a good analyst would scribble them in the margin. */
export function flags(c, d, price) {
  const r = ratios(c, d, price);
  const out = [];
  const add = (level, ar, en) => out.push({ level, ar, en });
  const S = d.statements;
  if (d.accumulatedLosses) add('red', 'الخسائر المتراكمة أكلت أكتر من نص رأس المال — القانون بيلزم بجمعية غير عادية تقرر استمرار الشركة.', 'Accumulated losses exceed half of paid-in capital — an EGM on going concern is mandatory.');
  if (d.auditorOpinion.kind !== 'clean') add('red', 'مراقب الحسابات مش مرتاح: ' + d.auditorOpinion.text_ar.split(':')[0] + '.', 'The auditor is not comfortable (' + d.auditorOpinion.kind + ').');
  if (d.debt.some((x) => x.overdue)) add('red', 'في تسهيلات قصيرة متأخرة السداد وبيتفاوضوا على جدولتها.', 'Short facilities overdue; rescheduling under negotiation.');
  if (!d.bank) {
    if (r.coverage != null && r.coverage < 1.5) add('red', `الربح التشغيلي بالعافية بيغطي الفوايد (${r.coverage.toFixed(1)} مرة). أي رفع للفايدة يقلبها خسارة.`, `EBIT barely covers interest (${r.coverage.toFixed(1)}×).`);
    if (r.usdDebtShare > c.fundamentals.revenueUsdPct + 0.25) add('red', `${Math.round(r.usdDebtShare * 100)}٪ من الديون بالدولار والإيرادات بالجنيه — أي تعويم بيكبّر الدين.`, `${Math.round(r.usdDebtShare * 100)}% of debt in USD vs EGP revenue — FX mismatch.`);
    if (r.recGrowth > r.growth + 0.15) add('red', `العملاء (البيع الآجل) زادوا ${Math.round(r.recGrowth * 100)}٪ والمبيعات ${Math.round(r.growth * 100)}٪ بس — أرباح على الورق لسه متحصلتش.`, `Receivables +${Math.round(r.recGrowth * 100)}% vs revenue +${Math.round(r.growth * 100)}%.`);
    if (S.filter((y) => y.fcf < 0).length >= 2 && S[2].netIncome > 0) add('red', 'بتكسب على الورق بس التدفق النقدي الحر سالب سنتين من تلاتة.', 'Profitable on paper but FCF negative in 2 of 3 years.');
    if (r.current < 1) add('red', `السيولة الجارية أقل من ١ (${r.current.toFixed(2)}) — الالتزامات القصيرة أكبر من الأصول القصيرة.`, `Current ratio below 1 (${r.current.toFixed(2)}).`);
    if (r.nde < 0) add('green', 'صافي نقدية: الكاش أكبر من كل الديون.', 'Net cash: cash exceeds all debt.');
    if (r.cashConversion != null && r.cashConversion > 1.1) add('green', 'كل جنيه ربح بيتحول لأكتر من جنيه كاش — جودة أرباح عالية.', 'Strong cash conversion.');
    if (r.growth > 0.3) add('green', `الإيرادات نامية ${Math.round(r.growth * 100)}٪ في سنة.`, `Revenue growth ${Math.round(r.growth * 100)}%.`);
  } else {
    if (r.npl < 0.035) add('green', 'جودة محفظة قروض ممتازة (تعثر قليل).', 'Clean loan book (low NPLs).');
    if (r.car > 0.19) add('green', 'كفاية رأس مال مريحة فوق الحد الرقابي.', 'Comfortable capital adequacy.');
  }
  if (r.pe != null && r.pe > 40) add('red', `مكرر الربحية ${r.pe.toFixed(0)} مرة — السعر بيسعّر نمو سنين قدام.`, `P/E ${r.pe.toFixed(0)} — pricing years of growth.`);
  if (r.pe == null) add('red', 'الشركة خسرانة — مفيش مكرر ربحية أصلًا.', 'Loss-making — no P/E.');
  if (r.pe != null && r.pe < 7 && r.roe > 0.15) add('green', `رخيص: مكرر ${r.pe.toFixed(1)} مع عائد على حقوق الملكية ${Math.round(r.roe * 100)}٪.`, `Cheap: P/E ${r.pe.toFixed(1)} with ROE ${Math.round(r.roe * 100)}%.`);
  if (r.dy > 0.08) add('green', `عائد توزيعات ${(r.dy * 100).toFixed(1)}٪ نقدًا.`, `Dividend yield ${(r.dy * 100).toFixed(1)}%.`);
  if (r.pb < 0.8 && r.roe > 0.05) add('green', 'السهم بيتداول بأقل من قيمته الدفترية.', 'Trades below book value.');
  return out;
}

/** What each ratio means, in the language a café regular would understand. */
export const RATIO_HELP = {
  pe: { ar: 'مكرر الربحية (P/E): السعر ÷ ربح السهم. يعني لو الربح ثابت، هتسترد فلوسك في كام سنة. أقل = أرخص (بس ممكن يكون رخيص لسبب).', en: 'Price ÷ EPS: years to earn back the price at constant profit.' },
  pb: { ar: 'مضاعف القيمة الدفترية (P/B): السعر ÷ حقوق المساهمين للسهم. أقل من ١ = بتشتري الجنيه بأقل من جنيه على الورق.', en: 'Price ÷ book value per share.' },
  evEbitda: { ar: 'EV/EBITDA: قيمة الشركة كلها (السوقية + صافي الدين) ÷ الربح قبل الفوايد والضرايب والإهلاك. بيقارن شركات بمديونيات مختلفة بعدل.', en: 'Enterprise value ÷ EBITDA — compares firms with different debt.' },
  de: { ar: 'الديون ÷ حقوق الملكية: الشركة مديونة بكام جنيه على كل جنيه ملك المساهمين.', en: 'Debt ÷ equity.' },
  nde: { ar: 'صافي الدين ÷ حقوق الملكية: الدين بعد ما تطرح الكاش. سالب = صافي نقدية (حلو).', en: 'Net debt ÷ equity; negative means net cash.' },
  current: { ar: 'نسبة التداول: الأصول المتداولة ÷ الالتزامات المتداولة. أقل من ١ = ممكن تتزنق في السداد.', en: 'Current assets ÷ current liabilities.' },
  coverage: { ar: 'تغطية الفوائد: الربح التشغيلي ÷ مصروف الفوايد. أقل من ١٫٥ = خطر، البنوك بتقلق.', en: 'EBIT ÷ interest expense.' },
  dy: { ar: 'عائد التوزيعات: الكوبون السنوي ÷ السعر. قارنه بعائد الشهادات في البنك.', en: 'Annual dividend ÷ price.' },
  fcfYield: { ar: 'عائد التدفق النقدي الحر: الكاش اللي فاضل بعد الاستثمارات ÷ القيمة السوقية. الأرباح ممكن تتجمّل، الكاش صعب.', en: 'Free cash flow ÷ market cap.' },
  roe: { ar: 'العائد على حقوق الملكية (ROE): الشركة بتكسب كام على كل ١٠٠ جنيه من فلوس المساهمين. لازم يكون أعلى من فايدة البنك.', en: 'Net income ÷ average equity.' },
  netMargin: { ar: 'هامش صافي الربح: من كل ١٠٠ جنيه مبيعات، كام بيفضل ربح.', en: 'Net income ÷ revenue.' },
  growth: { ar: 'نمو الإيرادات السنوي (بالجنيه — جزء منه تضخم مش نمو حقيقي).', en: 'Revenue growth (nominal — partly inflation).' },
  npl: { ar: 'نسبة القروض المتعثرة للبنوك.', en: 'Non-performing loans ratio (banks).' },
  car: { ar: 'معدل كفاية رأس المال للبنوك (الحد الرقابي حوالي ١٢٫٥٪).', en: 'Capital adequacy ratio (banks).' },
  costIncome: { ar: 'مصروفات ÷ دخل التشغيل للبنوك — أقل = أكفأ.', en: 'Cost-to-income (banks).' },
};

/** Screener presets: each is a predicate on (company, ratios). */
export const SCREENS = {
  value: { ar: 'قيمة: مكرر أقل من ٨ و P/B أقل من ١٫٥', en: 'Value: P/E < 8 and P/B < 1.5', fn: (c, r) => r.pe != null && r.pe < 8 && r.pb < 1.5 },
  income: { ar: 'توزيعات: عائد نقدي فوق ٦٪', en: 'Income: yield > 6%', fn: (c, r) => r.dy > 0.06 },
  strong: { ar: 'مركز مالي قوي: صافي نقدية أو مديونية أقل من ٠٫٣', en: 'Balance sheet: net cash or ND/E < 0.3', fn: (c, r) => r.nde == null || r.nde < 0.3 },
  growth: { ar: 'نمو: إيرادات/أرباح بتزيد فوق ٣٠٪', en: 'Growth > 30%', fn: (c, r) => r.growth > 0.3 },
  danger: { ar: '⚠️ منطقة الخطر: خسائر أو مديونية فوق ١٫٥', en: '⚠️ Danger: losses or ND/E > 1.5', fn: (c, r) => r.pe == null || (r.nde ?? 0) > 1.5 },
};

/**
 * Research-house report. The analyst's target is the hidden fair value seen through noise; a broker's
 * in-house research on a company it is underwriting is biased upward (conflict of interest).
 */
export function researchNote(c, d, price, { day = 0, house = 'independent' } = {}) {
  const rng = new RNG(`note:${c.symbol}:${day}:${house}`);
  const noise = house === 'independent' ? rng.normal(0, 0.06) : rng.normal(0.12, 0.08);
  const target = c.fairValue * (1 + noise);
  const up = target / price - 1;
  const rating = up > 0.15 ? 'buy' : up < -0.08 ? 'sell' : 'hold';
  return { target, upside: up, rating, house, conflict: house !== 'independent' };
}

function fmtM(x) { return (x / M).toLocaleString('en-US', { maximumFractionDigits: 0 }); }
export { r0 };
