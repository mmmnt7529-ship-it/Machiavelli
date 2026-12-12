// Career mode: one character, many trading days. Pure logic (no DOM) so it runs in Node tests.
//
// A career is a plain JSON object (saved to localStorage by the UI). It holds:
//   player       character sheet
//   date         the next trading session's date
//   wallet       money in the bank (outside the broker), earning savings interest
//   paperwork    broker choice, account-opening form, KYC risk profile, contract, investor code
//   deposits     transfers in flight to the broker (instant: fee, today · bank: free, next trading day)
//   account      the brokerage Account (serialized)
//   market       companies as they will open next session (reference = last close), index levels,
//                close history, corporate-action calendar
//   missions/xp  progression
//   journal      what happened, day by day

import { MarketSim } from '../engine/market.js';
import { Account } from '../engine/account.js';
import { RNG } from '../engine/rng.js';
import { nextTradingDay, addTradingDays, isTradingDay, parseYMD } from '../engine/calendar.js';
import { exDividendPrice } from '../engine/corporate-actions.js';
import { dividendNet } from '../engine/fees.js';
import { buildReport } from '../engine/report.js';
import { toMilli } from '../engine/price.js';
import { PRIOR_INDEX_LEVELS } from '../content/companies.js';
import { UNIVERSE } from '../content/universe.js';
import { ensureOHLC, recordOHLC, DIFFICULTY } from './deep.js';
import { assetsValue, walletPnl } from './assets.js';
import { applyRotation } from './picks.js';

export const SAVE_KEY = 'machiavelli.career.v1';
export const SAVINGS_RATE = 0.18;            // bank savings account, annual — verify_against_current_EGX_FRA_rules (illustrative)
export const INSTANT_FEE = { rate: 0.001, min: 0.5, max: 20, dailyCap: 120000 }; // instant transfer — illustrative
export const MIN_OPENING_DEPOSIT = 5000;

export const BACKGROUNDS = {
  employee: { ar: 'موظف في شركة — بادئ بتحويشة العمر', en: 'Salaried employee — life savings', wallet: 60000, xp: 0 },
  heir: { ar: 'ورثت شقة وبعتها', en: 'Inherited and sold a flat', wallet: 250000, xp: 0 },
  trader: { ar: 'تاجر في الموسكي — فاهم في السوق بس مش البورصة', en: 'Bazaar merchant — knows markets, not stocks', wallet: 500000, xp: 30 },
};

export const RANKS = [
  { xp: 0, ar: 'مبتدئ في الشاشة', en: 'Screen rookie' },
  { xp: 100, ar: 'متداول', en: 'Trader' },
  { xp: 300, ar: 'مستثمر واعي', en: 'Informed investor' },
  { xp: 650, ar: 'محترف', en: 'Professional' },
  { xp: 1100, ar: 'حوت', en: 'Whale' },
  { xp: 1800, ar: 'ميكافيلي', en: 'Machiavelli' },
];

export const MISSIONS = [
  { id: 'open_account', xp: 40, ar: 'افتح حساب تداول واستلم كود المستثمر', en: 'Open an account and receive your investor code' },
  { id: 'first_deposit', xp: 20, ar: 'حوّل فلوس لحساب السمسرة', en: 'Fund your brokerage account' },
  { id: 'read_papers', xp: 30, ar: 'افتح ملف شركة (القوائم المالية) قبل ما تشتري سهمها', en: 'Read a company file before buying it' },
  { id: 'first_trade', xp: 25, ar: 'نفّذ أول صفقة', en: 'Execute your first trade' },
  { id: 'profit_day', xp: 40, ar: 'اقفل يوم بربح صافي بعد كل المصاريف', en: 'Close a day with net profit after all fees' },
  { id: 'avoid_trap', xp: 60, ar: 'اتداول في يوم فيه تلاعب ومتقعش في الفخ', en: 'Trade on a manipulation day without falling for it' },
  { id: 'dividend', xp: 40, ar: 'اقبض أول كوبون توزيعات', en: 'Collect your first dividend' },
  { id: 'grade_a', xp: 80, ar: 'خد تقييم A أو S في تقرير يوم', en: 'Earn an A or S day grade' },
  { id: 'five_days', xp: 50, ar: 'كمّل ٥ أيام تداول', en: 'Complete 5 trading days' },
  { id: 'up_5pct', xp: 120, ar: 'كبّر ثروتك الكلية ٥٪', en: 'Grow total wealth by 5%' },
  { id: 'detective_1', xp: 80, ar: 'حل أول قضية في الهيئة', en: 'Solve your first case at the regulator' },
  { id: 'detective_3', xp: 150, ar: 'حل ٣ قضايا صح', en: 'Solve 3 cases correctly' },
  // the wider city
  { id: 'buy_gold', xp: 25, ar: 'اشتري أول جرام دهب من الصاغة', en: 'Buy your first gram of gold' },
  { id: 'wallet_profit', xp: 60, ar: 'خلي محفظة الدهب/الكريبتو تقفل يوم وهي كسبانة', en: 'Close a day with your gold/crypto wallet in profit' },
  { id: 'read_paper', xp: 20, ar: 'اشتري جرنال "صدى البورصة" واقراه', en: 'Buy and read the daily paper' },
  { id: 'follow_page', xp: 15, ar: 'تابع صفحة ميكافيلي البورصة على فيسبوك', en: 'Follow the Machiavelli page' },
  { id: 'page_comment', xp: 15, ar: 'اكتب أول تعليق على الصفحة', en: 'Comment on the page' },
  { id: 'quiz_3', xp: 50, ar: 'جاوب ٣ أسئلة يوم صح على الصفحة', en: 'Answer 3 daily quizzes correctly' },
  { id: 'join_group', xp: 15, ar: 'انضم لجروب بورصة على فيسبوك', en: 'Join a market group' },
  { id: 'diversify', xp: 50, ar: 'امسك ٣ أسهم مختلفة في نفس الوقت (تنويع)', en: 'Hold 3 different stocks at once' },
  { id: 'savings_1k', xp: 30, ar: 'اكسب ١٬٠٠٠ ج فوايد من حساب التوفير', en: 'Earn EGP 1,000 savings interest' },
  { id: 'domino_win', xp: 25, ar: 'اكسب دور دومينو على القهوة', en: 'Win a game of dominoes' },
  { id: 'ten_days', xp: 80, ar: 'عيش ١٠ أيام في السوق', en: 'Live 10 sessions in the market' },
  { id: 'tasks_streak', xp: 100, ar: 'خلّص مهام اليوم ٣ أيام ورا بعض', en: 'Finish the daily tasks 3 days in a row' },
  { id: 'mentor', xp: 40, ar: 'اسمع ٣ نصايح من نادين (المحللة)', en: 'Take 3 lessons from Nadine' },
  { id: 'up_15pct', xp: 200, ar: 'كبّر ثروتك الكلية ١٥٪', en: 'Grow total wealth by 15%' },
];

// ------------------------------------------------------------------ daily tasks (مهام اليوم)
// Three small, plain tasks each session, the same for a given career and day. Finishing all three pays
// a little cash and grows a streak. Tasks are reported by the UI with taskEvent(career, key).
export const TASKS = {
  read_company: { ar: 'افتح ملف أي شركة في مركز الأبحاث', en: 'Open a company file', icon: '📂', where: 'research' },
  trade: { ar: 'نفّذ صفقة في البورصة (شراء أو بيع)', en: 'Make a trade', icon: '🔔', where: 'exchange', needs: 'account' },
  paper: { ar: 'اشتري جرنال النهارده من الكشك', en: 'Buy today\'s paper', icon: '📰', where: 'kiosk' },
  page_react: { ar: 'اعمل رياكت على بوست في صفحة ميكافيلي (📘)', en: 'React to a page post', icon: '👍', where: 'phone' },
  page_quiz: { ar: 'جاوب سؤال اليوم على صفحة ميكافيلي', en: 'Answer the page quiz', icon: '🧠', where: 'phone' },
  chat_reply: { ar: 'رد على رسالة في الشات', en: 'Answer a chat message', icon: '💬', where: 'phone' },
  wallet: { ar: 'افتح المحفظة وشوف مكسبك', en: 'Check your wallet', icon: '💰', where: 'phone' },
  gold: { ar: 'اسأل على سعر الدهب في الصاغة', en: 'Check gold prices at the souk', icon: '🥇', where: 'souk' },
  cafe: { ar: 'اقعد على القهوة واسمع الكلام', en: 'Visit the café', icon: '☕', where: 'cafe' },
  bank: { ar: 'عدّي على البنك وشوف رصيدك', en: 'Visit the bank', icon: '🏦', where: 'bank' },
  lesson: { ar: 'اقرا درس اليوم في الجروب الرسمي', en: 'Read the group lesson', icon: '📖', where: 'phone' },
  poll: { ar: 'صوّت في استطلاع الصفحة', en: 'Vote in the page poll', icon: '🗳️', where: 'phone' },
};
export const TASK_REWARD = { xp: 15, cash: 150, streakBonus: 50 };

export function dailyTasks(career) {
  const t = (career.tasks = career.tasks || { day: -1, list: [], streak: 0, lastAll: -9, total: 0 });
  if (t.day === career.dayIndex) return t;
  const rng = new RNG(`${career.seed}:tasks:${career.dayIndex}`);
  const ready = career.paperwork?.stage === 'active';
  const pool = Object.keys(TASKS).filter((k) => !(TASKS[k].needs === 'account' && !ready));
  const list = [];
  if (ready && rng.chance(0.6)) list.push('trade');
  while (list.length < 3) { const k = rng.pick(pool); if (!list.includes(k)) list.push(k); }
  if (t.lastAll < career.dayIndex - 1) t.streak = 0;
  t.day = career.dayIndex; t.list = list.map((id) => ({ id, done: false })); t.paid = false;
  return t;
}
/** Report that the player did something. Returns { task, all, reward } when it completed a task. */
export function taskEvent(career, key) {
  const t = dailyTasks(career);
  const x = t.list.find((y) => y.id === key && !y.done);
  if (!x) return null;
  x.done = true;
  career.xp += TASK_REWARD.xp;
  t.total = (t.total || 0) + 1;
  const out = { task: key, all: false, reward: 0 };
  if (t.list.every((y) => y.done) && !t.paid) {
    t.paid = true;
    t.streak = t.lastAll === career.dayIndex - 1 ? t.streak + 1 : 1;
    t.lastAll = career.dayIndex;
    const cash = TASK_REWARD.cash + TASK_REWARD.streakBonus * Math.min(t.streak - 1, 6);
    career.wallet = round2(career.wallet + cash);
    out.all = true; out.reward = cash; out.streak = t.streak;
    log(career, 'money', `خلصت مهام اليوم 🎯 — مكافأة ${fmt(cash)} ج (ستريك ${t.streak}).`, `Daily tasks done — EGP ${fmt(cash)} (streak ${t.streak}).`);
    if (t.streak >= 3) completeMission(career, 'tasks_streak');
  }
  return out;
}
/** Missions that depend on state rather than on one click. Safe to call any time. */
export function checkMissions(career, cfg) {
  const pos = (career.account?.positions || []).filter((p) => p.qty > 0);
  if (pos.length >= 3) completeMission(career, 'diversify');
  if ((career.walletInterest || 0) >= 1000) completeMission(career, 'savings_1k');
  if (career.dayIndex >= 10) completeMission(career, 'ten_days');
  if (Object.values(career.assets?.gold || {}).some((h) => h.qty > 0)) completeMission(career, 'buy_gold');
  if (career.assets && career.assets.egpIn > 0 && walletPnl(career).pnl > 0) completeMission(career, 'wallet_profit');
  if ((career.fb?.quizRight || 0) >= 3) completeMission(career, 'quiz_3');
  if (Object.keys(career.groups?.joined || {}).length >= 2) completeMission(career, 'join_group');
  if (cfg && wealth(career, cfg) >= career.startWealth * 1.15) completeMission(career, 'up_15pct');
}

export function rankOf(xp) {
  let r = RANKS[0], i = 0;
  RANKS.forEach((x, k) => { if (xp >= x.xp) { r = x; i = k; } });
  return { ...r, index: i, next: RANKS[i + 1] || null };
}

// ------------------------------------------------------------------ creation
export function newCareer({ cfg, name, gender = 'm', avatar = {}, background = 'employee', seed = null, startDate = null, difficulty = 'normal', universe = 'full' }) {
  const bg0 = BACKGROUNDS[background] || BACKGROUNDS.employee;
  const diff = DIFFICULTY[difficulty] ? difficulty : 'normal';
  const bg = { ...bg0, wallet: Math.round(bg0.wallet * DIFFICULTY[diff].wallet) };
  const date = nextTradingDay(startDate || '2026-12-13', cfg, true);
  const companies = (universe === 'core' ? UNIVERSE.filter((c) => !c.gen) : UNIVERSE).map((c) => ({ ...c, fundamentals: { ...c.fundamentals } }));
  const career = {
    v: 1,
    seed: seed || 'career-' + Math.floor(Math.random() * 1e9),
    player: { name: name || 'المستثمر', gender, avatar, background },
    date, dayIndex: 0, calendarDate: date,
    wallet: bg.wallet, startWealth: bg.wallet, walletInterest: 0,
    paperwork: { stage: 'none', brokerId: null, form: null, risk: null, contractSigned: false, submittedOn: null, codeOn: null, investorCode: null, marginSigned: false },
    deposits: [],
    account: null,
    market: { companies, indexLevels: { ...PRIOR_INDEX_LEVELS }, history: Object.fromEntries(companies.map((c) => [c.symbol, [c.price]])), dividends: [], entitlements: [], tendered: [] },
    missions: Object.fromEntries(MISSIONS.map((m) => [m.id, false])),
    xp: bg.xp,
    journal: [{ date, kind: 'start', ar: `بدأت الرحلة بـ ${bg.wallet.toLocaleString('en-US')} جنيه في البنك.`, en: `Started with EGP ${bg.wallet.toLocaleString('en-US')} in the bank.` }],
    results: [],
    readToday: [],
    cases: { solved: 0, attempted: 0, history: [] },
    gossipSeen: null,
    difficulty: diff,
    readEver: {},
    badges: {},
    exams: {},
    papersBought: 0,
  };
  scheduleCorporateActions(career, cfg);
  ensureOHLC(career);
  return career;
}

// ------------------------------------------------------------------ paperwork
export function chooseBroker(career, brokerId) {
  career.paperwork.brokerId = brokerId;
  career.paperwork.stage = 'form';
}

export function submitForm(career, form) {
  const req = ['fullName', 'nationalId', 'mobile', 'address', 'job', 'income', 'source'];
  const missing = req.filter((k) => !String(form[k] ?? '').trim());
  if (missing.length) return { ok: false, missing };
  if (!/^[23]\d{13}$/.test(String(form.nationalId).replace(/\D/g, ''))) return { ok: false, missing: ['nationalId'] };
  if (!/^01[0125]\d{8}$/.test(String(form.mobile).replace(/\D/g, ''))) return { ok: false, missing: ['mobile'] };
  career.paperwork.form = { ...form };
  career.paperwork.stage = 'risk';
  return { ok: true };
}

/** KYC suitability questionnaire → risk profile. answers: array of 0..3 */
export const RISK_QUESTIONS = [
  { ar: 'لو المحفظة نزلت ٢٠٪ في شهر، هتعمل إيه؟', en: 'Portfolio down 20% in a month — you…', opts: [['أبيع كله فورًا', 'Sell everything'], ['أبيع جزء', 'Sell some'], ['أستنى', 'Wait'], ['أشتري تاني', 'Buy more']] },
  { ar: 'الفلوس دي محتاجها إمتى؟', en: 'When will you need this money?', opts: [['خلال شهور', 'Within months'], ['خلال سنة', 'Within a year'], ['٢–٥ سنين', '2–5 years'], ['مش محتاجها', 'Not needed']] },
  { ar: 'خبرتك في البورصة؟', en: 'Market experience?', opts: [['ولا حاجة', 'None'], ['سمعت من صحابي', 'From friends'], ['اتداولت قبل كده', 'Traded before'], ['شغلي', 'Professional']] },
  { ar: 'الفلوس دي نسبتها كام من كل اللي حيلتك؟', en: 'Share of your total savings?', opts: [['كله', 'All of it'], ['أكتر من النص', 'More than half'], ['ربع تقريبًا', 'About a quarter'], ['جزء صغير', 'A small part']] },
  { ar: 'تقبل تستلف من السمسار (مارجن) عشان تكبّر صفقاتك؟', en: 'Would you borrow (margin) to size up?', opts: [['أبدًا', 'Never'], ['مش عارف يعني إيه', 'Not sure what it is'], ['أحيانًا', 'Sometimes'], ['أكيد', 'Sure']] },
];
export function submitRisk(career, answers) {
  const score = answers.reduce((s, a) => s + a, 0);
  const profile = score <= 5 ? 'conservative' : score <= 10 ? 'balanced' : 'aggressive';
  career.paperwork.risk = { answers, score, profile };
  career.paperwork.stage = 'contract';
  return career.paperwork.risk;
}

export function signContract(career) {
  career.paperwork.contractSigned = true;
  career.paperwork.stage = 'waiting_code';
  career.paperwork.submittedOn = career.date;
  // The unified investor code (كود المستثمر الموحد) is issued by the depository the next trading day.
  career.paperwork.codeOn = career.date; // usable from the session AFTER submission: set at day roll
  career.paperwork.codePending = true;
  log(career, 'paper', 'قدمت ورق فتح الحساب وصورة البطاقة — الكود هيطلع يوم التداول الجاي.', 'Submitted the account papers — the investor code comes next trading day.');
}

export function signMargin(career) {
  career.paperwork.marginSigned = true;
  if (career.account) career.account.useMargin = true;
  log(career, 'paper', 'وقّعت عقد الشراء بالهامش (المارجن) — الفايدة بتتحسب كل يوم على الرصيد المدين.', 'Signed the margin agreement.');
}

export function accountReady(career) {
  return !!career.account && career.paperwork.stage === 'active';
}

// ------------------------------------------------------------------ money movement
export function instantFee(amount) {
  return Math.min(INSTANT_FEE.max, Math.max(INSTANT_FEE.min, Math.round(amount * INSTANT_FEE.rate * 100) / 100));
}

export function deposit(career, cfg, amount, method = 'bank') {
  amount = Math.floor(Number(amount));
  if (!(amount > 0)) return { ok: false, reason: 'AMOUNT' };
  if (!career.account) return { ok: false, reason: 'NO_ACCOUNT' };
  const fee = method === 'instant' ? instantFee(amount) : 0;
  if (method === 'instant') {
    const today = career.deposits.filter((d) => d.method === 'instant' && d.on === career.date).reduce((s, d) => s + d.amount, 0);
    if (today + amount > INSTANT_FEE.dailyCap) return { ok: false, reason: 'CAP' };
  }
  if (amount + fee > career.wallet + 1e-6) return { ok: false, reason: 'FUNDS' };
  career.wallet = round2(career.wallet - amount - fee);
  const availableOn = method === 'instant' ? career.date : nextTradingDay(career.date, cfg);
  const d = { amount, fee, method, on: career.date, availableOn, credited: false };
  career.deposits.push(d);
  if (method === 'instant') creditDeposit(career, d);
  if (!career.missions.first_deposit) completeMission(career, 'first_deposit');
  log(career, 'money', method === 'instant' ? `تحويل لحظي ${fmt(amount)} ج (رسوم ${fmt(fee, 2)}) — وصل فورًا.` : `تحويل بنكي ${fmt(amount)} ج — هيوصل ${availableOn}.`, method === 'instant' ? `Instant transfer EGP ${fmt(amount)} (fee ${fmt(fee, 2)}).` : `Bank transfer EGP ${fmt(amount)} — arrives ${availableOn}.`);
  return { ok: true, deposit: d };
}

function creditDeposit(career, d) {
  const a = career.account;
  a.cash = round2(a.cash + d.amount);
  a.startCash = round2((a.startCash || 0) + d.amount);
  d.credited = true;
}

export function withdraw(career, cfg, amount) {
  amount = Math.floor(Number(amount));
  const acc = Account.fromJSON(career.account, cfg);
  if (!(amount > 0) || amount > acc.withdrawable() + 1e-6) return { ok: false, reason: 'WITHDRAWABLE', max: acc.withdrawable() };
  career.account.cash = round2(career.account.cash - amount);
  career.account.startCash = round2(career.account.startCash - amount);
  // Withdrawals reach the bank the next trading day.
  career.pendingWithdrawals = career.pendingWithdrawals || [];
  career.pendingWithdrawals.push({ amount, availableOn: nextTradingDay(career.date, cfg) });
  log(career, 'money', `طلبت سحب ${fmt(amount)} ج — هيوصل البنك يوم التداول الجاي.`, `Withdrawal EGP ${fmt(amount)} requested.`);
  return { ok: true };
}

// ------------------------------------------------------------------ the day
/** Hidden story plan for a career day, deterministic in (seed, dayIndex). */
export function dayPlan(career) {
  const rng = new RNG(`${career.seed}:plan:${career.dayIndex}`);
  const cs = career.market.companies;
  const used = new Set(career.market.tendered);
  const pick = (pred) => {
    const xs = cs.filter((c) => pred(c) && !used.has(c.symbol));
    if (!xs.length) return null;
    const c = rng.pick(xs);
    used.add(c.symbol);
    return c.symbol;
  };
  const small = (c) => c.tags.includes('SME') || c.price < 2;
  const mid = (c) => c.tags.includes('NX70');
  const big = (c) => c.tags.includes('NX30');
  const r = rng.next();
  // regime mean reversion: after a strong run, profit-taking days get likelier (and vice versa)
  const ih = career.world?.indexHist || [];
  const m10 = ih.length > 10 ? ih.at(-1).NX30 / ih.at(-11).NX30 - 1 : 0;
  const pBlack = 0.05 + Math.min(0.3, Math.max(0, m10 * 1.6));
  const pEuph = 0.05 + Math.min(0.3, Math.max(0, -m10 * 1.6));
  let scenario = r < pBlack ? 'black_day' : r < pBlack + pEuph ? 'euphoria' : 'normal';
  // the story and the economy can force the day's mood (a crash chapter, a central-bank surprise)
  const forced = career.world?.forced?.[career.dayIndex];
  if (forced) scenario = forced;
  const plan = {
    pump: rng.chance(0.55) ? pick(small) : null,
    fake: rng.chance(0.45) ? pick((c) => small(c) || mid(c)) : null,
    leak: rng.chance(0.22) ? pick((c) => mid(c) && c.price > 2) : null,
    guru: rng.chance(0.35) ? pick((c) => mid(c) || small(c)) : null,
    block: rng.chance(0.3) ? pick(big) : null,
    earnings: [],
    macro: true, ambient: true, outage: true,
  };
  const nEarn = rng.int(0, 2);
  for (let i = 0; i < nEarn; i++) { const s = pick(() => true); if (s) plan.earnings.push(s); }
  return { plan, scenario };
}

/** Café gossip about the next session: some of it true, some noise. */
export function cafeGossip(career) {
  const { plan } = dayPlan(career);
  const rng = new RNG(`${career.seed}:gossip:${career.dayIndex}`);
  const cs = career.market.companies;
  const name = (s) => cs.find((c) => c.symbol === s)?.name_ar || s;
  const out = [];
  if (plan.pump && rng.chance(0.7)) out.push({ who: 'uncle', truth: 'pump', symbol: plan.pump, ar: `واحد صاحبي في جروب "الشلة" بيقول إن ${name(plan.pump)} (${plan.pump}) هيتطلع بكرة… بس قالي "متقولش لحد" 🤫`, en: `A friend in the "crew" group says ${plan.pump} will be pumped tomorrow…` });
  if (plan.leak && rng.chance(0.45)) out.push({ who: 'waiter', truth: 'leak', symbol: plan.leak, ar: `سمعت ناس لابسة بدل في الترابيزة اللي جنبي بيتكلموا عن "${name(plan.leak)}" و"عرض" و"صندوق خليجي"…`, en: `Suits at the next table whispering about ${plan.leak}, an "offer", a Gulf fund…` });
  if (plan.guru && rng.chance(0.6)) out.push({ who: 'young', truth: 'guru', symbol: plan.guru, ar: `أ. حازم بتاع صفحة "أسرار البورصة" قال إنه هيرشح سهم بكرة الصبح… الناس مستنية على نار.`, en: `The "Borsa Secrets" guru will post a pick tomorrow morning…` });
  for (const s of plan.earnings) if (rng.chance(0.5)) out.push({ who: 'accountant', truth: 'earnings', symbol: s, ar: `نتايج ${name(s)} نازلة بكرة. محدش عارف الأرقام… رسميًا.`, en: `${s} reports tomorrow.` });
  // noise
  const noisy = rng.pick(cs);
  out.push({ who: 'uncle', truth: 'noise', symbol: noisy.symbol, ar: rng.pick([`${noisy.symbol} ده هيبقى بـ ١٠٠ جنيه، اسمع مني`, `بيقولوا ${name(noisy.symbol)} عليها قضية ضرايب كبيرة… مش متأكد`, `سهم ${noisy.symbol} ده سهم الغلابة، كل اللي دخلوا كسبوا`]), en: `Random tip about ${noisy.symbol}.` });
  if (plan.block && rng.chance(0.35)) out.push({ who: 'banker', truth: 'block', symbol: plan.block, ar: `في مراجعة لمؤشر عالمي الأسبوع ده، و${name(plan.block)} زاد وزنه. الصناديق اللي بتمشي ورا المؤشر لازم تشتري.`, en: `An index review raised ${plan.block}'s weight — trackers must buy.` });
  return shuffle(out, rng);
}

/**
 * Prepare the trading session: applies settlements, corporate actions and builds the MarketSim.
 * Returns { sim, plan, scenario } — the UI drives sim.step() and then calls finishDay().
 */
export function startDay(career, cfg) {
  prepareMorning(career, cfg);
  const { plan, scenario } = dayPlan(career);
  const account = career.account ? Account.fromJSON(career.account, cfg) : new Account({ cfg, broker: cfg.brokers[0], cash: 0 });
  const sim = new MarketSim({
    cfg, companies: career.market.companies, priorIndexLevels: career.market.indexLevels,
    seed: `${career.seed}:day:${career.dayIndex}`, scenario, brokerId: account.broker.id,
    date: career.date, account, plan,
  });
  if (!career.account) sim.tradingLocked = 'NO_ACCOUNT';
  else if (career.paperwork.stage !== 'active') sim.tradingLocked = 'NO_INVESTOR_CODE';
  sim.openingEquity = account.equity(sim.refPrices());
  sim.career = true;
  return { sim, plan, scenario };
}

/** Morning: credit deposits/withdrawals that arrived, issue the investor code, pay dividends, go ex-div. */
export function prepareMorning(career, cfg) {
  if (career.morningDoneFor === career.date) return;
  career.morningDoneFor = career.date;
  const p = career.paperwork;
  if (p.codePending && career.date > p.submittedOn) {
    p.codePending = false;
    p.stage = 'active';
    p.investorCode = String(new RNG(career.seed + ':code').int(10_000_000, 99_999_999));
    career.account = new Account({ cfg, broker: cfg.brokers.find((b) => b.id === p.brokerId), cash: 0, useMargin: p.marginSigned }).toJSON();
    completeMission(career, 'open_account');
    log(career, 'paper', `وصل كود المستثمر الموحد: ${p.investorCode}. الحساب اتفعل.`, `Investor code issued: ${p.investorCode}. Account active.`);
  }
  if (career.account) for (const d of career.deposits) if (!d.credited && d.availableOn <= career.date) { creditDeposit(career, d); log(career, 'money', `وصل التحويل البنكي ${fmt(d.amount)} ج لحساب السمسرة.`, `Bank transfer of EGP ${fmt(d.amount)} arrived.`); }
  for (const w of career.pendingWithdrawals || []) if (!w.done && w.availableOn <= career.date) { w.done = true; career.wallet = round2(career.wallet + w.amount); }
  applyRotation(career);
  // dividends: pay entitlements due, then apply today's ex-dates
  const m = career.market;
  for (const e of m.entitlements) {
    if (e.paid || e.payDate > career.date || !career.account) continue;
    const n = dividendNet({ qty: e.qty, dps: e.dps, cfg });
    career.account.cash = round2(career.account.cash + n.net);
    career.account.dividends = round2((career.account.dividends || 0) + n.net);
    career.account.startCash = round2((career.account.startCash || 0));
    e.paid = true; e.net = n.net; e.tax = n.tax;
    completeMission(career, 'dividend');
    log(career, 'dividend', `اتصرف كوبون ${e.symbol}: ${fmt(n.gross, 2)} ج ناقص ضريبة ${fmt(n.tax, 2)} = ${fmt(n.net, 2)} ج.`, `Dividend ${e.symbol}: net EGP ${fmt(n.net, 2)}.`);
  }
  for (const dv of m.dividends) {
    if (dv.applied || dv.exDate !== career.date) continue;
    dv.applied = true;
    const c = m.companies.find((x) => x.symbol === dv.symbol);
    c.price = exDividendPrice(toMilli(c.price), dv.dps, cfg) / 1000;
    c.fairValue = Math.max(0.01, c.fairValue - dv.dps);
    const pos = career.account?.positions?.find((x) => x.symbol === dv.symbol);
    if (pos?.qty) {
      m.entitlements.push({ symbol: dv.symbol, qty: pos.qty, dps: dv.dps, payDate: dv.payDate });
      log(career, 'dividend', `${dv.symbol} النهارده "بدون كوبون" — السعر المرجعي نزل ${dv.dps} ج، وإنت مستحق ${fmt(pos.qty)} × ${dv.dps}.`, `${dv.symbol} goes ex-dividend today.`);
    }
  }
}

/** After the close: persist the account and the market, update progression. Returns the report. */
export function finishDay(career, cfg, sim) {
  const report = buildReport(sim);
  const traded = sim.playerFills.length > 0;
  // what the story layer needs to know about the day
  const closeOf = (sym) => sim.stock(sym)?.book.closePrice ?? null;
  career.lastFills = sim.playerFills.map((f) => ({ symbol: f.symbol, side: f.side, qty: f.qty, price: f.price / 1000, realized: f.realized, close: (closeOf(f.symbol) ?? f.price) / 1000 }));
  career.lastRead = [...career.readToday];
  career.lastSessionDate = career.date;
  career.market.lastStats = Object.fromEntries([...sim.stocks.values()].map((st) => [st.c.symbol, { value: st.book.stats.value || 0, trades: st.book.stats.trades || 0 }]));
  if (career.account) career.account = sim.account.toJSON();
  const m = career.market;
  const prevFv = Object.fromEntries(m.companies.map((c) => [c.symbol, c.fairValue]));
  m.companies = sim.nextDayCompanies().map(stripRuntime);
  // Fair values: keep company-specific news (earnings, takeovers) but strip most of the day's
  // market-wide drift, so a long career doesn't inflate every valuation; crashes and euphoria
  // then mean-revert over the following sessions, as they tend to.
  const lr = m.companies.map((c) => Math.log(c.fairValue / (prevFv[c.symbol] || c.fairValue)));
  const common = [...lr].sort((a, b) => a - b)[Math.floor(lr.length / 2)] || 0;
  const fvr = new RNG(`${career.seed}:fv:${career.dayIndex}`);
  m.companies.forEach((c) => { if (c.carryShock) { const k = 1 + (c.carryShock - 1) * 0.5; c.carryShock = Math.abs(k - 1) > 0.004 ? k : null; } });
  m.companies.forEach((c, i) => { if (prevFv[c.symbol]) c.fairValue = Math.round(prevFv[c.symbol] * Math.exp((lr[i] - common * 0.9) * 0.85 + fvr.normal(-0.0002, 0.004)) * 1000) / 1000; });
  m.indexLevels = sim.indexLevels();
  recordOHLC(career, sim);
  for (const c of m.companies) (m.history[c.symbol] = m.history[c.symbol] || []).push(c.price);
  for (const s of sim.stories) if (s.type === 'real_leak') m.tendered.push(s.symbol);
  career.lastStories = sim.stories.map((s) => ({ id: s.id, type: s.type, symbol: s.symbol, title_ar: s.title_ar, truth: s.truth }));
  // savings interest on the bank wallet for the calendar days until the next session
  const next = nextTradingDay(career.date, cfg);
  const days = Math.round((parseYMD(next) - parseYMD(career.date)) / 864e5);
  const interest = round2(career.wallet * SAVINGS_RATE / 365 * days);
  career.wallet = round2(career.wallet + interest);
  career.walletInterest = round2((career.walletInterest || 0) + interest);
  if (traded) {
    career.results.push({ date: career.date, net: report.summary.net, pnlPct: report.summary.pnlPct, grade: report.scores.grade, trades: report.summary.trades, fees: sim.playerFills.reduce((s, f) => s + f.fees.total, 0) });
    completeMission(career, 'first_trade');
    if (report.summary.net > 0) completeMission(career, 'profit_day');
    if (['A', 'S'].includes(report.scores.grade)) completeMission(career, 'grade_a');
    const trapDay = sim.stories.some((s) => ['pump_dump', 'fake_rumor', 'scalping'].includes(s.type));
    if (trapDay && report.flags.some((f) => f.key === 'AVOIDED_TRAPS')) completeMission(career, 'avoid_trap');
    const boughtRead = sim.playerFills.some((f) => f.side === 'BUY' && career.readToday.includes(f.symbol));
    if (boughtRead) completeMission(career, 'read_papers');
    if (career.results.length >= 5) completeMission(career, 'five_days');
    career.xp += Math.max(0, Math.round(report.scores.overall / 10));
  }
  if (wealth(career, cfg) >= career.startWealth * 1.05) completeMission(career, 'up_5pct');
  if (traded) taskEvent(career, 'trade');
  checkMissions(career, cfg);
  log(career, 'day', `جلسة ${career.date}: ${traded ? `صافي ${fmt(report.summary.net, 2)} ج · تقييم ${report.scores.grade}` : 'متداولتش'}.`, `Session ${career.date}: ${traded ? `net ${fmt(report.summary.net, 2)} · grade ${report.scores.grade}` : 'no trades'}.`);
  career.date = next;
  career.dayIndex += 1;
  career.readToday = [];
  scheduleCorporateActions(career, cfg);
  return report;
}

/** Skip a session (stay home): the market still trades, settlement and interest still run. */
export function skipDay(career, cfg) {
  const { sim } = startDay(career, cfg);
  sim.runToEnd();
  return finishDay(career, cfg, sim);
}

function stripRuntime(c) { return c; }

/** Announce cash dividends a few sessions ahead (record → ex-date → payment). */
export function scheduleCorporateActions(career, cfg) {
  const m = career.market;
  const rng = new RNG(`${career.seed}:ca:${career.dayIndex}`);
  if (career.dayIndex > 0 && !rng.chance(0.45)) return;
  const payers = m.companies.filter((c) => c.fundamentals.dps > 0 && !m.dividends.some((d) => d.symbol === c.symbol && !d.applied) && !m.tendered.includes(c.symbol));
  if (!payers.length) return;
  const c = rng.pick(payers);
  const dps = Math.round(c.fundamentals.dps * rng.range(0.4, 0.6) * 100) / 100; // interim / tranche
  if (dps <= 0) return;
  const exDate = addTradingDays(career.date, rng.int(2, 4), cfg);
  const payDate = addTradingDays(exDate, 2, cfg);
  m.dividends.push({ symbol: c.symbol, dps, announced: career.date, exDate, payDate, applied: false });
  log(career, 'news', `${c.name_ar} أعلنت كوبون ${dps} ج للسهم — آخر يوم شراء للاستحقاق قبل ${exDate}، والصرف ${payDate}.`, `${c.symbol} declared EGP ${dps}/share — ex-date ${exDate}, paid ${payDate}.`);
}

// ------------------------------------------------------------------ progression & helpers
export function completeMission(career, id) {
  if (career.missions[id]) return false;
  const m = MISSIONS.find((x) => x.id === id);
  if (!m) return false;
  career.missions[id] = true;
  career.xp += m.xp;
  career.newMissions = [...(career.newMissions || []), id];
  return true;
}

export function markRead(career, symbol) {
  taskEvent(career, 'read_company');
  if (!career.readToday.includes(symbol)) career.readToday.push(symbol);
  career.readEver = career.readEver || {};
  career.readEver[symbol] = (career.readEver[symbol] || 0) + 1;
}

export function prices(career) {
  return Object.fromEntries(career.market.companies.map((c) => [c.symbol, toMilli(c.price)]));
}

export function wealth(career, cfg) {
  let w = career.wallet;
  for (const d of career.deposits) if (!d.credited) w += d.amount;
  for (const x of career.pendingWithdrawals || []) if (!x.done) w += x.amount;
  if (career.account) w += Account.fromJSON(career.account, cfg).equity(prices(career));
  w += assetsValue(career);
  return round2(w);
}

export function recordCase(career, result) {
  career.cases.attempted += 1;
  if (result.correct) career.cases.solved += 1;
  career.cases.history.push({ date: career.date, type: result.truthType, symbol: result.symbol, score: result.score, correct: result.correct });
  career.xp += Math.round(result.score / 5);
  if (result.correct) completeMission(career, 'detective_1');
  if (career.cases.solved >= 3) completeMission(career, 'detective_3');
}

function log(career, kind, ar, en) { career.journal.push({ date: career.date, kind, ar, en }); if (career.journal.length > 200) career.journal.shift(); }
function round2(x) { return Math.round(x * 100) / 100; }
function fmt(x, d = 0) { return Number(x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); }
function shuffle(a, rng) { for (let i = a.length - 1; i > 0; i--) { const j = rng.int(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; }

export function saveCareer(career, storage) { storage.setItem(SAVE_KEY, JSON.stringify(career)); }
export function loadCareer(storage) {
  try {
    const s = storage.getItem(SAVE_KEY);
    if (!s) return null;
    const k = JSON.parse(s);
    k.difficulty = k.difficulty || 'easy'; // saves from before difficulty levels keep the old, short chapters
    k.readEver = k.readEver || Object.fromEntries((k.lastRead || []).map((x) => [x, 1]));
    k.badges = k.badges || {}; k.exams = k.exams || {}; k.papersBought = k.papersBought || 0;
    ensureOHLC(k);
    return k;
  } catch { return null; }
}
export { isTradingDay };
