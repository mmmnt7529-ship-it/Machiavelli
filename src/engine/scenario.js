// The "Director": builds the hidden script of a trading day — stories with rumor
// lifecycles (leak → whisper → unusual activity → Telegram → Facebook → news → disclosure),
// pump-and-dump syndicate phases, insider windows, macro shocks, and broker outages.
// The player never sees this script until the after-action report reveals it.

import { ENTITIES } from '../content/personas.js';

export const hm = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };

export const SCENARIOS = {
  normal: { label_ar: 'يوم عادي', label_en: 'Normal day' },
  black_day: { label_ar: 'يوم أسود — صدمة ضريبية', label_en: 'Black day — tax shock' },
  euphoria: { label_ar: 'يوم الصفقة الخليجية', label_en: 'Gulf mega-deal euphoria' },
};

/** The classic single-day demo plan. Career days and detective cases pass their own plan. */
export const DEFAULT_PLAN = { pump: 'OBEN', leak: 'WAHA', fake: 'RMTX', earnings: ['DCBK'], guru: null, block: null, macro: true, ambient: true, outage: true };

/**
 * plan: which stock gets which story today. Any key may be null/absent to skip that story.
 *   pump, leak, fake, guru, block : symbol | null
 *   earnings                      : symbol[]  (beat/miss is rolled, or forced with earningsBeat: { SYM: true|false })
 *   macro, ambient, outage        : boolean
 */
export function buildDayScript({ rng, scenario = 'normal', companies, brokerId, plan = DEFAULT_PLAN }) {
  const ev = [];
  const stories = [];
  const bySym = Object.fromEntries(companies.map((c) => [c.symbol, c]));
  const fmt = (p) => (p < 1 ? p.toFixed(3) : p.toFixed(2));
  const jitter = (t, j = 6) => t + rng.int(-j, j);
  plan = { ...DEFAULT_PLAN, ...plan };

  // ------------------------------------------------------------ 1) Pump & dump on a penny stock
  if (bySym[plan.pump]) {
    const s = bySym[plan.pump];
    const p0 = s.price;
    const id = 'pump_' + s.symbol;
    const tAcc = hm('10:00'), tSq = jitter(hm('11:25')), tWh = jitter(hm('11:45'), 4), tTg = jitter(hm('12:05'), 3);
    const tFb = tTg + rng.int(15, 25), tDist = tTg + rng.int(3, 8), tInq = tFb + rng.int(25, 45);
    const tReply = tInq + rng.int(20, 35), tDone = Math.min(hm('14:20'), tReply + 10);
    stories.push({
      id, type: 'pump_dump', symbol: s.symbol, truth: 'manipulation',
      title_ar: `تعطيش وتصريف على ${s.name_ar}`,
      stages: [
        { t: tAcc, key: 'accumulate', label_ar: 'تجميع هادي من الشلة' },
        { t: tSq, key: 'squeeze', label_ar: 'تعطيش السهم ورسم الشاشة' },
        { t: tWh, key: 'whisper', label_ar: 'همس في جروب الواتساب' },
        { t: tTg, key: 'telegram', label_ar: 'توصية VIP على تليجرام' },
        { t: tDist, key: 'distribute', label_ar: 'تصريف في الأفراد' },
        { t: tFb, key: 'facebook', label_ar: 'بوست الخبير على فيسبوك' },
        { t: tInq, key: 'inquiry', label_ar: 'استفسار البورصة' },
        { t: tReply, key: 'reply', label_ar: 'رد الشركة: لا أحداث جوهرية' },
        { t: tDone, key: 'done', label_ar: 'انتهاء العملية' },
      ],
    });
    ev.push({ t: tAcc, kind: 'syndicate', symbol: s.symbol, phase: 'accumulate', storyId: id });
    ev.push({ t: tSq, kind: 'syndicate', symbol: s.symbol, phase: 'squeeze', storyId: id });
    ev.push({ t: tWh, kind: 'post', persona: 'shella', symbol: s.symbol, tpl: 'pump_whisper', vars: { P: fmt(p0 * 1.04) }, effect: { hype: 0.15, follow: { intensity: 1.5, duration: 20, side: 'BUY' } }, storyId: id });
    ev.push({ t: tTg, kind: 'post', persona: 'captain', symbol: s.symbol, tpl: 'pump_telegram', vars: { P: fmt(p0 * 1.06), T1: fmt(p0 * 1.35), T2: fmt(p0 * 1.8) }, effect: { hype: 0.7, follow: { intensity: 9, duration: 40, side: 'BUY' } }, storyId: id });
    ev.push({ t: tTg + rng.int(4, 9), kind: 'post', persona: 'saqr', symbol: s.symbol, tpl: 'pump_amplify', vars: { T1: fmt(p0 * 1.35), T2: fmt(p0 * 1.8) }, effect: { hype: 0.3, follow: { intensity: 4, duration: 30, side: 'BUY' } }, storyId: id });
    ev.push({ t: tDist, kind: 'syndicate', symbol: s.symbol, phase: 'distribute', storyId: id });
    ev.push({ t: tFb, kind: 'post', persona: 'hazem', symbol: s.symbol, tpl: 'pump_facebook', vars: { N: s.name_ar, T2: fmt(p0 * 2), X: fmt(p0 * 0.8) }, effect: { hype: 0.5, follow: { intensity: 7, duration: 35, side: 'BUY' } }, storyId: id });
    ev.push({ t: tFb + rng.int(8, 15), kind: 'post', persona: 'nour', symbol: s.symbol, tpl: 'honest_warning', vars: { X: '١٠' }, effect: { hype: -0.1 }, storyId: id });
    ev.push({ t: tInq, kind: 'news', outlet: 'exchange', key: 'exchange_inquiry', symbol: s.symbol, effect: { hype: -0.25, panic: 0.2 }, storyId: id });
    ev.push({ t: tInq + 6, kind: 'post', persona: 'captain', symbol: s.symbol, tpl: 'pump_distribute_cover', vars: { T2: fmt(p0 * 1.8) }, effect: { hype: 0.15, follow: { intensity: 3, duration: 15, side: 'BUY' } }, storyId: id });
    ev.push({ t: tReply, kind: 'news', outlet: 'exchange', key: 'no_material_events', symbol: s.symbol, effect: { hype: -rng.range(0.5, 0.9), panic: rng.range(0.3, 0.8), follow: { intensity: rng.range(3, 7), duration: 30, side: 'SELL' } }, storyId: id });
    ev.push({ t: tDone, kind: 'syndicate', symbol: s.symbol, phase: 'done', storyId: id });
    ev.push({ t: tReply + 12, kind: 'post', persona: 'bearish', symbol: s.symbol, tpl: 'bear_take', vars: {}, effect: {}, storyId: id });
  }

  // ------------------------------------------------------------ 2) Real leak → tender offer
  if (bySym[plan.leak]) {
    const s = bySym[plan.leak];
    const id = 'leak_' + s.symbol;
    const premium = rng.range(0.28, 0.42);
    const offer = Math.round(s.price * (1 + premium) * 100) / 100;
    const tIns = jitter(hm('10:10')), tWh = jitter(hm('11:05')), tTg = jitter(hm('12:30'), 8);
    const tSusp = jitter(hm('13:10'), 5), tDisc = tSusp + rng.int(15, 30);
    stories.push({
      id, type: 'real_leak', symbol: s.symbol, truth: 'real',
      title_ar: `تسريب عرض شراء إجباري على ${s.name_ar}`,
      offerPrice: offer, premium,
      stages: [
        { t: tIns, key: 'insider', label_ar: 'شراء من أطراف مطلعة' },
        { t: tWh, key: 'whisper', label_ar: 'همس في جروب مقفول' },
        { t: tTg, key: 'telegram', label_ar: 'ملاحظة أحجام غير عادية على تليجرام' },
        { t: tSusp, key: 'suspension', label_ar: 'إيقاف السهم لحين الإفصاح' },
        { t: tDisc, key: 'disclosure', label_ar: `إفصاح: عرض شراء بـ ${offer.toFixed(2)}` },
      ],
    });
    ev.push({ t: tIns, kind: 'insider', symbol: s.symbol, dir: 1, strength: 1.6, until: tSusp, accts: ['INSIDER-1', 'INSIDER-2', 'INSIDER-3'], storyId: id });
    ev.push({ t: tIns, kind: 'fv', symbol: s.symbol, truePct: premium * 0.95, storyId: id });
    ev.push({ t: tWh, kind: 'post', persona: 'shella', symbol: s.symbol, tpl: 'real_leak_whisper', vars: {}, effect: { hype: 0.15, follow: { intensity: 1.2, duration: 30, side: 'BUY' } }, storyId: id });
    ev.push({ t: tTg, kind: 'post', persona: 'bullnile', symbol: s.symbol, tpl: 'real_leak_telegram', vars: {}, effect: { hype: 0.25, follow: { intensity: 2.5, duration: 25, side: 'BUY' } }, storyId: id });
    ev.push({ t: tSusp, kind: 'suspend', symbol: s.symbol, storyId: id });
    ev.push({ t: tSusp, kind: 'news', outlet: 'exchange', key: 'suspension', symbol: s.symbol, effect: {}, storyId: id });
    ev.push({ t: tDisc, kind: 'news', outlet: 'exchange', key: 'tender_offer', symbol: s.symbol, vars: { E: ENTITIES.gulf_fund.name_ar, P: offer.toFixed(2), X: Math.round(premium * 100) }, effect: { fvPublicPct: premium * 0.95 }, storyId: id });
    ev.push({ t: tDisc + 5, kind: 'news', outlet: 'exchange', key: 'resume_tomorrow', symbol: s.symbol, effect: {}, storyId: id });
  }

  // ------------------------------------------------------------ 3) Fake rumor
  if (bySym[plan.fake]) {
    const s = bySym[plan.fake];
    const id = 'fake_' + s.symbol;
    const tFb = jitter(hm('10:40')), tAmp = tFb + rng.int(10, 18), tInq = jitter(hm('12:05'), 10), tRep = tInq + rng.int(30, 50);
    stories.push({
      id, type: 'fake_rumor', symbol: s.symbol, truth: 'fake',
      title_ar: `إشاعة استحواذ صيني مفبركة على ${s.name_ar}`,
      stages: [
        { t: tFb, key: 'facebook', label_ar: 'بوست "مصادر خاصة" على فيسبوك' },
        { t: tAmp, key: 'telegram', label_ar: 'قنوات تليجرام تعيد النشر' },
        { t: tInq, key: 'inquiry', label_ar: 'استفسار البورصة' },
        { t: tRep, key: 'reply', label_ar: 'الشركة تنفي — لا أحداث جوهرية' },
      ],
    });
    ev.push({ t: tFb, kind: 'post', persona: 'hazem', symbol: s.symbol, tpl: 'fake_rumor', vars: { N: s.name_ar }, effect: { hype: 0.6, follow: { intensity: 7, duration: 35, side: 'BUY' } }, storyId: id });
    ev.push({ t: tAmp, kind: 'post', persona: 'saqr', symbol: s.symbol, tpl: 'fake_rumor_amplify', vars: {}, effect: { hype: 0.4, follow: { intensity: 5, duration: 25, side: 'BUY' } }, storyId: id });
    ev.push({ t: tInq, kind: 'news', outlet: 'exchange', key: 'exchange_inquiry', symbol: s.symbol, effect: { hype: -0.2, panic: 0.15 }, storyId: id });
    ev.push({ t: tRep, kind: 'news', outlet: 'exchange', key: 'no_material_events', symbol: s.symbol, effect: { hype: -rng.range(0.6, 1.0), panic: rng.range(0.25, 0.85), follow: { intensity: rng.range(3, 8), duration: 40, side: 'SELL' } }, storyId: id });
  }

  // ------------------------------------------------------------ 4) Earnings
  for (const sym of plan.earnings || []) {
    const s = bySym[sym];
    if (!s) continue;
    const id = 'earn_' + s.symbol;
    const rolled = rng.chance(0.55);
    const beat = plan.earningsBeat?.[sym] ?? rolled;
    const surprise = rng.range(0.02, 0.05) * (beat ? 1 : -1);
    const tDisc = jitter(hm('11:00'), 10);
    stories.push({
      id, type: 'earnings', symbol: s.symbol, truth: 'real', surprise,
      title_ar: `نتائج أعمال ${s.name_ar} — ${beat ? 'أعلى' : 'أقل'} من التوقعات`,
      stages: [
        { t: tDisc - 45, key: 'insider', label_ar: 'تسريب محدود قبل الإفصاح' },
        { t: tDisc, key: 'disclosure', label_ar: 'الإفصاح الرسمي عن النتائج' },
      ],
    });
    ev.push({ t: tDisc - 45, kind: 'insider', symbol: s.symbol, dir: Math.sign(surprise), strength: 0.8, until: tDisc, storyId: id });
    ev.push({ t: tDisc - 45, kind: 'fv', symbol: s.symbol, truePct: surprise, storyId: id });
    ev.push({ t: tDisc, kind: 'news', outlet: 'exchange', key: beat ? 'earnings_beat' : 'earnings_miss', symbol: s.symbol,
      vars: { X: Math.round(rng.range(beat ? 18 : 4, beat ? 41 : 15)), Y: Math.round(Math.abs(surprise) * 100 * 2) },
      effect: { fvPublicPct: surprise, hype: beat ? 0.2 : -0.15, panic: beat ? 0 : 0.15, follow: { intensity: 6, duration: 25, side: beat ? 'BUY' : 'SELL' } }, storyId: id });
  }

  // ------------------------------------------------------------ 5) Macro
  if (!plan.macro) { /* quiet macro day */ }
  else if (scenario === 'black_day') {
    const id = 'macro_tax';
    const t = jitter(hm('10:35'), 5);
    stories.push({ id, type: 'macro', truth: 'real', title_ar: 'صدمة مسودة الضريبة الجديدة', stages: [{ t, key: 'news', label_ar: 'تسريب مسودة تعديل ضريبي' }] });
    ev.push({ t, kind: 'news', outlet: 'masr_money', key: 'tax_shock', effect: { mood: -0.9, foreign: -0.9, panicAll: 0.6, fvAllPct: -0.06 }, storyId: id });
    ev.push({ t: t + 8, kind: 'post', persona: 'bearish', tpl: 'panic', vars: {}, effect: {}, storyId: id });
    ev.push({ t: t + 15, kind: 'post', persona: 'saqr', tpl: 'panic', vars: {}, effect: { panicAll: 0.3 }, storyId: id });
  } else if (scenario === 'euphoria') {
    const id = 'macro_gulf';
    const t = jitter(hm('10:20'), 5);
    stories.push({ id, type: 'macro', truth: 'real', title_ar: 'صفقة استثمار خليجي ضخمة', stages: [{ t, key: 'news', label_ar: 'إعلان الصفقة' }] });
    ev.push({ t, kind: 'news', outlet: 'nile_eco', key: 'gulf_deal', vars: { X: rng.int(18, 35) }, effect: { mood: 0.8, foreign: 0.7, fvAllPct: 0.05, fxPct: -0.03 }, storyId: id });
    ev.push({ t: t + 10, kind: 'post', persona: 'bullnile', tpl: 'euphoria', vars: {}, effect: { hypeAll: 0.2 }, storyId: id });
  } else {
    const which = rng.pick(['parallel_fx', 'cd_launch', 'rating_outlook']);
    const id = 'macro_' + which;
    const t = rng.int(hm('11:15'), hm('13:00'));
    const effects = {
      parallel_fx: { mood: 0.25, fxPct: 0.04, foreign: -0.2 },
      cd_launch: { mood: -0.35, fvAllPct: -0.015 },
      rating_outlook: { mood: 0.3, foreign: 0.5, fvAllPct: 0.01 },
    };
    const vars = { X: which === 'cd_launch' ? rng.int(24, 30) : rng.int(8, 22), B: ENTITIES.state_bank.name_ar };
    stories.push({ id, type: 'macro', truth: 'real', title_ar: { parallel_fx: 'شائعات تحريك سعر الصرف', cd_launch: 'شهادة ادخار بعائد مرتفع تسحب السيولة', rating_outlook: 'رفع النظرة المستقبلية' }[which], stages: [{ t, key: 'news', label_ar: 'الخبر' }] });
    ev.push({ t, kind: 'news', outlet: which === 'rating_outlook' ? 'nile_eco' : 'masr_money', key: which, vars, effect: effects[which], storyId: id });
  }

  // ------------------------------------------------------------ 6) Ambient: uncle, dealer, analyst, outage
  if (plan.ambient) {
    const pool = (xs) => { const ok = xs.filter((x) => bySym[x]); return ok.length ? ok : companies.map((c) => c.symbol); };
    const uncleSym = rng.pick(pool(['WAHA', 'RMTX', 'AHRE', 'QNSH']));
    ev.push({ t: rng.int(hm('10:30'), hm('12:30')), kind: 'post', persona: 'uncle', symbol: uncleSym, tpl: 'uncle_tip', vars: {}, effect: {} });
    ev.push({ t: hm('09:40'), kind: 'post', persona: 'dealer', symbol: rng.pick(pool(['DCBK', 'AHRE', 'SNFR'])), tpl: 'dealer_tip', vars: {}, effect: {} });
  }
  // ------------------------------------------------------------ 7) Scalping guru (detective / career)
  if (bySym[plan.guru]) {
    const s = bySym[plan.guru];
    const id = 'guru_' + s.symbol;
    const tBuy = jitter(hm('10:05'), 5), tPost = jitter(hm('11:20'), 10), tSell = tPost + rng.int(2, 6), tEnd = tPost + rng.int(55, 80);
    const lot = s.price < 1 ? 9000 : 22000;
    stories.push({
      id, type: 'scalping', symbol: s.symbol, truth: 'manipulation', guruPersona: 'hazem',
      title_ar: `"الخبير" لمّ ${s.name_ar} قبل ما يرشحه وباع في متابعينه`,
      stages: [
        { t: tBuy, key: 'accumulate', label_ar: 'حساب الخبير بيشتري بهدوء' },
        { t: tPost, key: 'facebook', label_ar: 'بوست ترشيح "فرصة العمر"' },
        { t: tSell, key: 'distribute', label_ar: 'البيع في المتابعين' },
        { t: tEnd, key: 'done', label_ar: 'خرج بالكامل' },
      ],
    });
    ev.push({ t: tBuy, kind: 'guru', symbol: s.symbol, buyFrom: tBuy, buyUntil: tPost - 3, sellFrom: tSell, sellUntil: tEnd, lot, target: Math.round((s.price < 1 ? 1_400_000 : 120_000) * rng.range(0.7, 1.3) * (s.price < 1 ? 1 : 10 / Math.max(5, s.price))), storyId: id });
    ev.push({ t: tPost, kind: 'post', persona: 'hazem', symbol: s.symbol, tpl: 'guru_pick', vars: { N: s.name_ar, T1: fmt(s.price * 1.25), T2: fmt(s.price * 1.6) }, effect: { hype: 0.65, follow: { intensity: 8, duration: 40, side: 'BUY' } }, storyId: id });
    ev.push({ t: tPost + rng.int(6, 12), kind: 'post', persona: 'saqr', symbol: s.symbol, tpl: 'pump_amplify', vars: { T1: fmt(s.price * 1.25), T2: fmt(s.price * 1.6) }, effect: { hype: 0.25, follow: { intensity: 3, duration: 25, side: 'BUY' } }, storyId: id });
  }
  // ------------------------------------------------------------ 8) Legit block buyer (false alarm)
  if (bySym[plan.block]) {
    const s = bySym[plan.block];
    const id = 'block_' + s.symbol;
    const t0 = jitter(hm('10:15'), 10), t1 = t0 + rng.int(150, 200);
    stories.push({
      id, type: 'block_rebalance', symbol: s.symbol, truth: 'real',
      title_ar: `صندوق أجنبي بيزوّد وزن ${s.name_ar} بعد مراجعة مؤشر عالمي — مفيش مخالفة`,
      stages: [
        { t: hm('09:00'), key: 'disclosure', label_ar: 'إعلان مراجعة المؤشر العالمي (منشور من أسبوع)' },
        { t: t0, key: 'block', label_ar: 'تنفيذ شراء الصندوق على مدار الجلسة' },
        { t: t1, key: 'done', label_ar: 'انتهى الشراء' },
      ],
    });
    ev.push({ t: t0, kind: 'insider', symbol: s.symbol, dir: 1, strength: 2.2, until: t1, owner: 'FOREIGN', tag: { cls: 'foreign', nat: 'FR', kind: 'INST' }, accts: ['FOREIGN-FUND-INDEX'], capMul: 1.07, size: 120000, storyId: id });
    ev.push({ t: t0 + rng.int(40, 70), kind: 'post', persona: 'shella', symbol: s.symbol, tpl: 'pump_whisper', vars: { P: fmt(s.price * 1.03) }, effect: { hype: 0.1, follow: { intensity: 1, duration: 15, side: 'BUY' } }, storyId: id });
  }
  if (brokerId && plan.outage) {
    const p = { nile_sec: 0.25, barq: 0.45, pyramid_pro: 0.15, horus_prime: 0.08 }[brokerId] ?? 0.2;
    if (rng.chance(p)) {
      // Outages cluster around the busiest, most news-heavy minutes.
      const t = rng.pick([hm('10:01'), hm('12:06'), hm('13:00')]) + rng.int(0, 5);
      ev.push({ t, kind: 'outage', until: t + rng.int(4, 12) });
    }
  }

  ev.sort((a, b) => a.t - b.t);
  return { events: ev, stories };
}
