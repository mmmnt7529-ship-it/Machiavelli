// The Inspector (المحقق): the player works in the regulator's trading-surveillance department.
//
// A case is a real simulated session (same engine as the trading game) in which one hidden story
// happened on the target stock. The file the inspector receives is built only from what a regulator
// would actually have: the automated alert, minute bars, the account-level trade log (who bought and
// sold, at what prices, when), the KYC files behind those investor codes (names, phones, addresses,
// devices/IPs, brokers, links to insiders), the social-media posts and the official disclosures.
//
// The inspector must decide WHAT happened (pump-and-dump, insider trading, guru scalping, or a false
// alarm), WHO did it, WHICH evidence proves it, and the SANCTION. Then the hidden script is revealed.

import { MarketSim } from '../engine/market.js';
import { RNG } from '../engine/rng.js';
import { ALL_COMPANIES, PRIOR_INDEX_LEVELS } from '../content/companies.js';
import { dossier } from '../content/financials.js';
import { personName, phone, address, nationalId, JOBS } from '../content/names.js';
import { PERSONAS } from '../content/personas.js';
import { hhmm } from '../engine/market.js';

export const CASE_TYPES = {
  pump_dump: { ar: 'تلاعب: تعطيش وتصريف (شلة)', en: 'Pump & dump ring', truthGroup: 'SYNDICATE', sanction: 'refer' },
  insider: { ar: 'تداول بناءً على معلومات داخلية', en: 'Insider trading', truthGroup: 'INSIDER', sanction: 'refer' },
  scalping: { ar: 'سكالبينج: ترشيح السهم بعد شرائه ثم البيع للمتابعين', en: 'Scalping by a social-media "guru"', truthGroup: 'GURU', sanction: 'fine' },
  false_alarm: { ar: 'إنذار كاذب — تداول مشروع', en: 'False alarm — legitimate trading', truthGroup: null, sanction: 'none' },
};

export const SANCTIONS = {
  none: { ar: 'حفظ التحقيق — لا مخالفة', en: 'Close the file — no violation' },
  warning: { ar: 'إنذار كتابي للعميل والسمسار', en: 'Written warning' },
  fine: { ar: 'غرامة + تجميد الحسابات + غلق الصفحة', en: 'Fine + freeze accounts + take down page' },
  refer: { ar: 'إحالة للنيابة العامة (تلاعب/معلومات داخلية) + تجميد', en: 'Refer to the public prosecutor + freeze' },
};

export const EVIDENCE = {
  same_ip: { ar: 'حسابات مختلفة بتدخل أوامرها من نفس الجهاز/الـIP', en: 'Different accounts entering orders from the same device/IP' },
  shared_kyc: { ar: 'بيانات تعارف مشتركة (نفس العنوان أو الموبايل) بين حسابات', en: 'Shared KYC data (address/phone) across accounts' },
  wash: { ar: 'صفقات بيع وشراء بين حسابات نفس المجموعة (غسيل)', en: 'Wash trades between accounts of the same group' },
  bought_before_post: { ar: 'الحساب اشترى قبل البوست وباع بعده في المتابعين', en: 'Account bought before the post and sold right after' },
  page_owner: { ar: 'صاحب الحساب هو نفسه أدمن الصفحة اللي رشّحت السهم', en: 'Account holder is the admin of the page that recommended the stock' },
  board_link: { ar: 'صلة قرابة/عمل بعضو مجلس إدارة الشركة', en: 'Family/work link to a board member' },
  before_disclosure: { ar: 'شراء مكثف قبل إفصاح جوهري مباشرةً', en: 'Heavy buying right before a material disclosure' },
  dormant: { ar: 'حسابات نايمة من سنين صحيت فجأة على السهم ده بس', en: 'Long-dormant accounts suddenly active in this stock only' },
  index_review: { ar: 'الشراء متسق مع إعلان منشور مسبقًا (مراجعة مؤشر) ومن صندوق مرخّص', en: 'Buying consistent with a pre-published index review by a licensed fund' },
  market_maker: { ar: 'أكبر الحسابات صانع سوق مرخّص بيوازن الطلبات', en: 'Largest account is a licensed market maker' },
};

const TRUE_EVIDENCE = {
  pump_dump: ['same_ip', 'shared_kyc', 'wash'],
  insider: ['board_link', 'before_disclosure', 'dormant'],
  scalping: ['bought_before_post', 'page_owner'],
  false_alarm: ['index_review', 'market_maker'],
};

const BROKER_NAMES = ['النيل للأوراق المالية', 'برق للتداول', 'بيراميد برو', 'حورس برايم'];

/**
 * Build a case. type: one of CASE_TYPES keys (random if omitted). Runs a headless session (~0.2 s).
 */
export function generateCase({ cfg, seed = 'case-' + Math.floor(Math.random() * 1e9), type = null, companies = ALL_COMPANIES, indexLevels = PRIOR_INDEX_LEVELS, date = '2026-12-14' }) {
  const rng = new RNG('case:' + seed);
  type = type || rng.pick(['pump_dump', 'insider', 'scalping', 'false_alarm', 'pump_dump', 'scalping']);
  const pool = {
    pump_dump: (c) => c.tags.includes('SME') || c.price < 2,
    insider: (c) => c.tags.includes('NX70') && c.price > 2,
    scalping: (c) => c.tags.includes('NX70') || c.tags.includes('SME'),
    false_alarm: (c) => c.tags.includes('NX30') && c.symbol !== 'DCBK',
  }[type];
  const target = rng.pick(companies.filter(pool));
  const plan = { pump: null, leak: null, fake: null, guru: null, block: null, earnings: [], macro: false, ambient: true, outage: false };
  if (type === 'pump_dump') plan.pump = target.symbol;
  if (type === 'insider') plan.leak = target.symbol;
  if (type === 'scalping') plan.guru = target.symbol;
  if (type === 'false_alarm') plan.block = target.symbol;
  // background noise on other stocks so the feed isn't only about the target
  const others = companies.filter((c) => c.symbol !== target.symbol);
  plan.earnings = [rng.pick(others).symbol];
  if (rng.chance(0.5)) plan.fake = rng.pick(others.filter((c) => c.price < 15)).symbol;

  const sim = new MarketSim({ cfg, companies, priorIndexLevels: indexLevels, seed: 'case-sim:' + seed, scenario: 'normal', date, plan, tapeSymbols: [target.symbol] });
  sim.tradingLocked = 'NO_ACCOUNT';
  sim.runToEnd();
  return buildFile({ sim, rng, type, target, seed });
}

function buildFile({ sim, rng, type, target, seed }) {
  const sym = target.symbol;
  const st = sim.stock(sym);
  const b = st.book;
  const tape = sim.tapes[sym];
  const d = dossier(target);

  // ------------------------------------------------ minute bars
  const barMap = new Map();
  for (const t of tape) {
    const m = Math.floor(t.time);
    let x = barMap.get(m);
    if (!x) { x = { t: m, o: t.price, h: t.price, l: t.price, c: t.price, v: 0 }; barMap.set(m, x); }
    x.h = Math.max(x.h, t.price); x.l = Math.min(x.l, t.price); x.c = t.price; x.v += t.qty;
  }
  const bars = [...barMap.values()].sort((a, c) => a.t - c.t);

  // ------------------------------------------------ accounts
  const acc = new Map();
  const get = (id, owner) => {
    let a = acc.get(id);
    if (!a) { a = { id, owner, buyQty: 0, sellQty: 0, buyVal: 0, sellVal: 0, trades: 0, first: null, last: null, selfTrades: 0, groupTrades: 0, log: [] }; acc.set(id, a); }
    return a;
  };
  for (const t of tape) {
    const bA = get(t.buyAcct, t.buyOwner), sA = get(t.sellAcct, t.sellOwner);
    bA.buyQty += t.qty; bA.buyVal += t.value; sA.sellQty += t.qty; sA.sellVal += t.value;
    for (const a of [bA, sA]) { a.trades++; a.first = a.first ?? t.time; a.last = t.time; }
    if (t.buyOwner === t.sellOwner && t.buyOwner === 'SYNDICATE') { bA.groupTrades++; sA.groupTrades++; }
    if (bA.log.length < 400) bA.log.push({ t: t.time, side: 'BUY', price: t.price, qty: t.qty, cp: t.sellAcct });
    if (sA.log.length < 400) sA.log.push({ t: t.time, side: 'SELL', price: t.price, qty: t.qty, cp: t.buyAcct });
  }
  const truthGroup = CASE_TYPES[type].truthGroup;
  const isCulprit = (a) => truthGroup && a.owner === truthGroup;
  const all = [...acc.values()].map((a) => ({ ...a, gross: a.buyVal + a.sellVal }));
  all.sort((x, y) => y.gross - x.gross);
  const chosen = [];
  for (const a of all) if (isCulprit(a) && chosen.length < 7) chosen.push(a);
  for (const a of all) if (!chosen.includes(a) && chosen.length < 11 && a.gross > 0) chosen.push(a);
  chosen.sort((x, y) => y.gross - x.gross);

  // ------------------------------------------------ KYC files
  const board = d.board;
  const sharedAddr = address(rng), sharedIp = `41.${rng.int(32, 47)}.${rng.int(1, 254)}.${rng.int(2, 250)}`;
  const sharedPhonePrefix = phone(rng).slice(0, 8);
  const synBroker = rng.pick(BROKER_NAMES);
  const openWeek = `2026-${String(rng.int(9, 11)).padStart(2, '0')}-${String(rng.int(3, 20)).padStart(2, '0')}`;
  const guru = PERSONAS.hazem;
  let synIdx = 0, insIdx = 0;
  const files = chosen.map((a) => {
    const code = String(new RNG(seed + a.id).int(10_000_000, 99_999_999));
    const k = { code, id: a.id };
    const r = new RNG('kyc:' + seed + ':' + a.id);
    const base = (over = {}) => {
      const p = personName(r, { female: r.chance(0.3) });
      return { name: p.full, nid: maskId(nationalId(r)), phone: phone(r), address: address(r), job: r.pick(JOBS), broker: r.pick(BROKER_NAMES), opened: `${r.int(2009, 2025)}-${String(r.int(1, 12)).padStart(2, '0')}-${String(r.int(1, 28)).padStart(2, '0')}`, ip: `${r.pick([41, 156, 197, 102])}.${r.int(1, 254)}.${r.int(1, 254)}.${r.int(2, 250)}`, kind: 'فرد', lastActive: 'نشط بانتظام', notes: [], ...over };
    };
    let f;
    switch (a.owner) {
      case 'SYNDICATE': {
        const j = synIdx++;
        const fam = j < 3 ? 'العشري' : null;
        const p = personName(r, { female: j === 1 || j === 3, family: fam });
        f = base({ name: p.full, job: ['تاجر', 'ربة منزل', 'طالب', 'على المعاش', 'موظف حكومي'][j % 5], broker: synBroker, opened: openWeek, ip: sharedIp, phone: j < 2 ? sharedPhonePrefix + String(r.int(100, 999)) : phone(r), address: j < 3 ? sharedAddr : address(r) });
        if (j === 1) f.notes.push('دخل سنوي مُصرّح به ٦٠ ألف جنيه — حجم تعاملاته النهارده يتجاوز ٢٠ ضعف دخله.');
        if (j === 0) f.notes.push('توكيل عام صادر منه لـ ' + personName(r, { family: 'العشري' }).full + ' لإدارة حسابات أقاربه.');
        break;
      }
      case 'INSIDER': {
        const j = insIdx++;
        const bm = board[j === 0 ? 0 : j === 1 ? 1 : 2];
        if (j === 0) f = base({ name: personName(r, { female: true, family: bm.family }).full, job: 'ربة منزل', notes: [`زوجة/قريبة ${bm.role_ar} (${bm.full}) — بنفس العنوان في سجل الشركة.`], lastActive: 'آخر عملية من ٣ سنين' });
        else if (j === 1) f = base({ job: 'سائق خاص', notes: [`يعمل سائقًا لدى ${bm.full} (${bm.role_ar}) منذ ٢٠١٨.`], lastActive: 'آخر عملية من سنتين' });
        else f = base({ job: 'مستشار مالي', notes: ['شريك في مكتب استشارات بيقدم خدمات للشركة في صفقة "مشروع سري" حسب عقد استشارات.'], lastActive: 'آخر عملية من ٥ سنين' });
        break;
      }
      case 'GURU': {
        f = base({ name: personName(r, { family: 'المنياوي' }).full.replace(/^\S+/, 'حازم'), job: 'مدرب تداول (حر)', notes: [`رقم الموبايل ده نفسه رقم التواصل على صفحة "${guru.name}" (${guru.handle}).`, 'إجمالي متابعين الصفحة ' + guru.followers.toLocaleString('en-US') + '.'] });
        break;
      }
      case 'FOREIGN':
        if (a.id === 'FOREIGN-FUND-INDEX') f = base({ name: 'Atlas EM Index Fund (صندوق مؤشرات أجنبي)', kind: 'مؤسسة أجنبية', job: 'صندوق استثمار مرخص', broker: 'حورس برايم (أمين حفظ: بنك أجنبي)', notes: ['إشعار مسبق للبورصة بمراجعة أوزان مؤشر عالمي — منشور يوم ' + `2026-12-0${r.int(1, 7)}` + '.', 'سياسة الصندوق: يتبع المؤشر حرفيًا (Passive).'], ip: 'خوادم أمين الحفظ' });
        else f = base({ name: `صندوق ${r.pick(['Pharos', 'Nile Frontier', 'Sahara', 'Delta EM'])} (أجنبي)`, kind: 'مؤسسة أجنبية', job: 'صندوق استثمار', ip: 'خوادم أمين الحفظ' });
        break;
      case 'MM':
        f = base({ name: 'شركة النيل لصناعة السوق', kind: 'صانع سوق مرخّص', job: 'صانع سوق', notes: ['ترخيص صانع سوق ساري — ملتزم بعروض شراء وبيع مستمرة.'], ip: 'خادم الشركة' });
        break;
      case 'ARAB':
        f = base({ kind: r.chance(0.5) ? 'فرد عربي' : 'مؤسسة عربية', notes: r.chance(0.3) ? ['حساب مفتوح من ٦ شهور بس — بس بيتداول على ١٢ سهم مختلف.'] : [] });
        break;
      case 'VALUE':
        f = base({ name: `صندوق ${r.pick(['الأمان', 'النماء', 'المستقبل', 'الثقة'])} للاستثمار في الأسهم`, kind: 'مؤسسة محلية', job: 'صندوق استثمار' });
        break;
      default:
        f = base({ notes: r.chance(0.15) ? ['حساب جديد (أقل من شهر).'] : [] });
    }
    const net = a.buyQty - a.sellQty;
    return {
      ...k, ...f, owner: a.owner,
      stats: { buyQty: a.buyQty, sellQty: a.sellQty, buyVal: a.buyVal, sellVal: a.sellVal, net, avgBuy: a.buyQty ? a.buyVal / a.buyQty : null, avgSell: a.sellQty ? a.sellVal / a.sellQty : null, trades: a.trades, first: hhmm(a.first), last: hhmm(a.last), share: (a.buyQty + a.sellQty) / 2 / Math.max(1, b.stats.volume), groupTrades: a.groupTrades },
      log: a.log.slice(0, 120).map((x) => ({ ...x, clock: hhmm(x.t) })),
    };
  });
  // counterparties: show codes instead of internal ids where we have a file
  const codeOf = new Map(files.map((f) => [f.id, f.code]));
  for (const f of files) for (const x of f.log) x.cpCode = codeOf.get(x.cp) || '—';
  files.forEach((f, i) => { f.label = `#${i + 1}`; });

  // ------------------------------------------------ feed & alert
  const posts = sim.feed.posts.filter((p) => p.symbol === sym || rng.chance(0.15)).map((p) => ({ clock: p.clock, persona: p.persona, text: p.text, symbol: p.symbol, likes: p.likes, shares: p.shares }));
  const news = sim.feed.news.filter((n) => n.symbol === sym || (!n.symbol && rng.chance(0.4))).map((n) => ({ clock: n.clock, title_ar: n.title_ar, title_en: n.title_en, body_ar: n.body_ar, outlet: n.outlet, symbol: n.symbol }));
  const close = b.closePrice ?? b.lastOrRef();
  const high = b.stats.high ?? b.ref;
  // "Normal" turnover for this stock: what the rest of the market traded per unit of liquidity today.
  const perLiq = [...sim.stocks.values()].filter((x) => x.c.symbol !== sym && !x.suspended).map((x) => x.book.stats.value / x.c.liquidity).sort((p, q) => p - q);
  const baseValue = perLiq[Math.floor(perLiq.length / 2)] * target.liquidity * 0.8;
  const avgVol = Math.round(baseValue / (b.ref / 1000));
  const alert = {
    symbol: sym, name_ar: target.name_ar, name_en: target.name_en,
    ref: b.ref, close, high, low: b.stats.low ?? b.ref, volume: b.stats.volume, value: b.stats.value, trades: b.stats.trades,
    chg: close / b.ref - 1, maxUp: high / b.ref - 1, volMultiple: b.stats.volume / Math.max(1, avgVol),
    topShare: files.length ? Math.max(...files.map((f) => f.stats.share)) : 0,
    rule_ar: 'تنبيه آلي: حركة سعرية وأحجام غير معتادة مقارنة بمتوسط ٢٠ جلسة',
  };

  const story = sim.stories.find((s) => s.symbol === sym);
  const truth = {
    type, symbol: sym,
    culprits: files.filter((f) => truthGroup && f.owner === truthGroup).map((f) => f.code),
    evidence: TRUE_EVIDENCE[type],
    sanction: CASE_TYPES[type].sanction,
    story: story ? { title_ar: story.title_ar, stages: story.stages.map((x) => ({ ...x, clock: hhmm(x.t) })) } : null,
    profit: culpritProfit(type, st, close),
  };
  const evidenceOptions = shuffleArr(Object.keys(EVIDENCE), rng);
  return { id: seed, date: sim.date, alert, bars, ref: b.ref, band: b.band, files, posts, news, dossier: { board: d.board, holders: d.holders, disclosures: d.disclosures.slice(0, 4) }, evidenceOptions, truth };
}

function culpritProfit(type, st, close) {
  if (type === 'pump_dump') { const s = st.syndicate; return s.proceeds - s.cost + s.pos * close / 1000; }
  if (type === 'scalping' && st.guru) { const g = st.guru; return g.proceeds - g.cost + g.pos * close / 1000; }
  if (type === 'insider') { const v = st.classVol?.insider; return v ? (v.buyQty * close / 1000 - v.buy) : 0; }
  return 0;
}

/** Grade the inspector's verdict. answer: { type, suspects: [codes], evidence: [keys], sanction } */
export function gradeCase(file, answer) {
  const T = file.truth;
  const typeOk = answer.type === T.type;
  const sel = new Set(answer.suspects || []);
  const tru = new Set(T.culprits);
  const tp = [...sel].filter((x) => tru.has(x)).length;
  let f1;
  if (!tru.size) f1 = sel.size === 0 ? 1 : Math.max(0, 1 - sel.size * 0.34);
  else { const p = sel.size ? tp / sel.size : 0, r = tp / tru.size; f1 = p + r ? (2 * p * r) / (p + r) : 0; }
  const ev = new Set(answer.evidence || []);
  const evTrue = T.evidence.filter((e) => ev.has(e)).length;
  const evFalse = [...ev].filter((e) => !T.evidence.includes(e)).length;
  const evScore = Math.max(0, (evTrue / T.evidence.length) - evFalse * 0.25);
  const sanctionOk = answer.sanction === T.sanction || (T.type === 'scalping' && answer.sanction === 'refer');
  const score = Math.round(40 * (typeOk ? 1 : 0) + 30 * f1 + 15 * evScore + 15 * (sanctionOk ? 1 : 0));
  const correct = typeOk && f1 >= 0.6;
  // Accusing innocent people of a crime has a cost in the story.
  const wrongful = [...sel].filter((x) => !tru.has(x)).length;
  return { score, correct, typeOk, f1, evScore, sanctionOk, wrongful, truthType: T.type, symbol: T.symbol };
}

function maskId(id) { return id.slice(0, 7) + '•••••' + id.slice(-2); }
function shuffleArr(a, rng) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = rng.int(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; }
