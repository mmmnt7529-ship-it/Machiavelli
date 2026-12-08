// The deep layer of the career: a real price history (OHLCV) for every stock, technical analysis
// computed from it, a business profile for every company (what it does, plants, clients, inputs,
// competitors, the market maker and investor relations), valuation tools (peers, Graham, DDM,
// DCF), licensing exams generated from the game's own numbers, and badges.
// Pure logic, no DOM: everything here runs in Node tests.

import { RNG } from '../engine/rng.js';
import { dossier, ratios } from '../content/financials.js';
import { FIRST_M, FIRST_F, FAMILY } from '../content/names.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const r2 = (x) => Math.round(x * 100) / 100;
const r3 = (x) => Math.round(x * 1000) / 1000;
const median = (a) => { const s = a.filter((x) => x != null && isFinite(x)).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
const fmt = (x, d = 2) => Number(x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });

// ------------------------------------------------------------------ price history (OHLCV)
/** Typical daily value traded (EGP) for a company, from its liquidity score. */
export function typicalValue(c) { return 1.6e6 * Math.pow(c.liquidity || 3, 1.75); }

/**
 * Backfill `n` sessions of OHLCV that END at the company's current price. Deterministic per seed.
 * Regimes (trend up, trend down, range) make real chart patterns appear.
 */
export function backfill(c, seed, n = 160) {
  const rng = new RNG(`${seed}:ohlc:${c.symbol}`);
  const vol = c.vol || 0.02;
  const rets = [];
  let regime = 0, left = 0;
  for (let i = 0; i < n; i++) {
    if (left <= 0) { regime = rng.pick([-1, 0, 0, 1, 1]); left = rng.int(12, 35); }
    left--;
    const drift = regime * vol * 0.22;
    let r = rng.normal(drift, vol);
    if (rng.chance(0.02)) r += rng.normal(0, vol * 4); // gaps on news
    rets.push(clamp(r, -0.095, 0.095));
  }
  // walk backward from the current close
  const closes = new Array(n);
  closes[n - 1] = c.price;
  for (let i = n - 1; i > 0; i--) closes[i - 1] = closes[i] / Math.exp(rets[i]);
  const base = typicalValue(c);
  const out = [];
  for (let i = 0; i < n; i++) {
    const cl = closes[i];
    const prev = i ? closes[i - 1] : cl / Math.exp(rets[0]);
    const o = prev * Math.exp(rng.normal(0, vol * 0.25));
    const span = Math.abs(rng.normal(0, vol * 0.7));
    const h = Math.max(o, cl) * (1 + span * rng.range(0.2, 1));
    const l = Math.min(o, cl) * (1 - span * rng.range(0.2, 1));
    const v = Math.round((base / cl) * Math.exp(rng.normal(0, 0.45)) * (1 + Math.abs(rets[i]) * 25));
    out.push({ t: i - n, o: tick(o), h: tick(h), l: tick(l), c: tick(cl), v });
  }
  out[n - 1].c = c.price;
  return out;
}
const tick = (p) => (p < 1 ? r3(p) : r2(p));

/**
 * Saves keep only the REAL sessions, compactly ([o,h,l,c,v] per bar, the last 200). The deep history
 * before the career started is rebuilt deterministically from the seed whenever it is needed, so a
 * 256-stock market still fits in browser storage. Older saves (object bars with backfill) are migrated.
 */
export function ensureOHLC(career) {
  const m = career.market;
  m.ohlc = m.ohlc || {};
  for (const [sym, arr] of Object.entries(m.ohlc)) {
    if (arr.length && !Array.isArray(arr[0])) m.ohlc[sym] = arr.filter((b) => b.t >= 0).map((b) => [b.o, b.h, b.l, b.c, b.v]);
  }
}

const BAR_CACHE = new Map();
/** Full bar series for a symbol: rebuilt backfill + the career's real sessions. */
export function barsOf(career, sym) {
  const m = career.market;
  ensureOHLC(career);
  const real = m.ohlc[sym] || [];
  const key = `${career.seed}:${sym}:${career.dayIndex}:${real.length}`;
  if (BAR_CACHE.has(key)) return BAR_CACHE.get(key);
  const c = m.companies.find((x) => x.symbol === sym);
  const hist = m.history?.[sym] || [c.price];
  const startPx = real.length ? hist[Math.max(0, hist.length - 1 - real.length)] ?? hist[0] : hist.at(-1);
  const pre = backfill({ ...c, price: startPx }, career.seed, 160);
  const bars = [...pre, ...real.map((b, i) => ({ t: i, o: b[0], h: b[1], l: b[2], c: b[3], v: b[4] }))];
  if (BAR_CACHE.size > 600) BAR_CACHE.clear();
  BAR_CACHE.set(key, bars);
  return bars;
}

/** After a real session: append the day's OHLCV from the order books (prices in milli-EGP). */
export function recordOHLC(career, sim) {
  const m = career.market;
  ensureOHLC(career);
  for (const st of sim.stocks.values()) {
    const s = st.book.stats, sym = st.c.symbol;
    const close = (st.book.closePrice ?? s.last ?? st.book.ref) / 1000;
    const arr = (m.ohlc[sym] = m.ohlc[sym] || []);
    arr.push([tick((s.open ?? s.last ?? st.book.ref) / 1000), tick((s.high ?? close * 1000) / 1000), tick((s.low ?? close * 1000) / 1000), tick(close), s.volume || 0]);
    if (arr.length > 200) arr.splice(0, arr.length - 200);
  }
}

// ------------------------------------------------------------------ indicators
export function sma(xs, n) { const out = []; let s = 0; for (let i = 0; i < xs.length; i++) { s += xs[i]; if (i >= n) s -= xs[i - n]; out.push(i >= n - 1 ? s / n : null); } return out; }
export function ema(xs, n) { const k = 2 / (n + 1); const out = []; let e = null; for (let i = 0; i < xs.length; i++) { e = e == null ? xs[i] : xs[i] * k + e * (1 - k); out.push(i >= n - 1 ? e : null); } return out; }
export function rsi(xs, n = 14) {
  const out = new Array(xs.length).fill(null);
  let g = 0, l = 0;
  for (let i = 1; i < xs.length; i++) {
    const d = xs[i] - xs[i - 1];
    if (i <= n) { g += Math.max(d, 0); l += Math.max(-d, 0); if (i === n) { g /= n; l /= n; out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l); } continue; }
    g = (g * (n - 1) + Math.max(d, 0)) / n; l = (l * (n - 1) + Math.max(-d, 0)) / n;
    out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
  }
  return out;
}
export function macd(xs, f = 12, s = 26, sig = 9) {
  const ef = ema(xs, f), es = ema(xs, s);
  const line = xs.map((_, i) => (ef[i] != null && es[i] != null ? ef[i] - es[i] : null));
  const valid = line.map((x) => x ?? 0);
  const firstIdx = line.findIndex((x) => x != null);
  const sigRaw = ema(valid.slice(firstIdx), sig);
  const signal = line.map((_, i) => (i >= firstIdx ? sigRaw[i - firstIdx] : null));
  return { line, signal, hist: line.map((x, i) => (x != null && signal[i] != null ? x - signal[i] : null)) };
}
export function bollinger(xs, n = 20, k = 2) {
  const mid = sma(xs, n);
  const up = [], lo = [];
  for (let i = 0; i < xs.length; i++) {
    if (mid[i] == null) { up.push(null); lo.push(null); continue; }
    let v = 0; for (let j = i - n + 1; j <= i; j++) v += (xs[j] - mid[i]) ** 2;
    const sd = Math.sqrt(v / n);
    up.push(mid[i] + k * sd); lo.push(mid[i] - k * sd);
  }
  return { mid, up, lo };
}
export function atr(bars, n = 14) {
  const tr = bars.map((b, i) => (i ? Math.max(b.h - b.l, Math.abs(b.h - bars[i - 1].c), Math.abs(b.l - bars[i - 1].c)) : b.h - b.l));
  return ema(tr, n);
}
/** Support / resistance: swing highs and lows (5-bar pivots) clustered within 1.5%. */
export function levels(bars, price) {
  const piv = [];
  for (let i = 2; i < bars.length - 2; i++) {
    const b = bars[i];
    if (b.h >= bars[i - 1].h && b.h >= bars[i - 2].h && b.h >= bars[i + 1].h && b.h >= bars[i + 2].h) piv.push(b.h);
    if (b.l <= bars[i - 1].l && b.l <= bars[i - 2].l && b.l <= bars[i + 1].l && b.l <= bars[i + 2].l) piv.push(b.l);
  }
  piv.sort((a, b) => a - b);
  const clusters = [];
  for (const p of piv) { const c = clusters.at(-1); if (c && p / c.avg - 1 < 0.015) { c.n++; c.sum += p; c.avg = c.sum / c.n; } else clusters.push({ n: 1, sum: p, avg: p }); }
  const strong = clusters.filter((c) => c.n >= 2);
  const sup = strong.filter((c) => c.avg < price).sort((a, b) => b.avg - a.avg)[0];
  const res = strong.filter((c) => c.avg > price).sort((a, b) => a.avg - b.avg)[0];
  return { support: sup ? tick(sup.avg) : null, supportTouches: sup?.n || 0, resistance: res ? tick(res.avg) : null, resistanceTouches: res?.n || 0 };
}

/** Everything the technical tab needs, plus a plain-language reading. */
export function technical(career, sym) {
  const bars = barsOf(career, sym);
  const cl = bars.map((b) => b.c);
  const price = cl.at(-1);
  const s20 = sma(cl, 20), s50 = sma(cl, 50), s100 = sma(cl, 100);
  const R = rsi(cl), M = macd(cl), B = bollinger(cl), A = atr(bars);
  const vols = bars.map((b) => b.v);
  const v20 = sma(vols, 20);
  const last = (a) => a.at(-1);
  const prev = (a) => a.at(-2);
  const lv = levels(bars.slice(-120), price);
  const hi = Math.max(...bars.slice(-120).map((b) => b.h)), lo = Math.min(...bars.slice(-120).map((b) => b.l));
  const sig = [];
  const add = (k, tone, ar, en) => sig.push({ k, tone, ar, en });
  const trend = last(s20) && last(s50) ? (price > last(s20) && last(s20) > last(s50) ? 'up' : price < last(s20) && last(s20) < last(s50) ? 'down' : 'side') : 'side';
  if (trend === 'up') add('trend', 'pos', `اتجاه صاعد: السعر فوق متوسط ٢٠ (${fmt(last(s20))}) ومتوسط ٢٠ فوق متوسط ٥٠ (${fmt(last(s50))}).`, 'Uptrend: price > SMA20 > SMA50.');
  else if (trend === 'down') add('trend', 'neg', `اتجاه هابط: السعر تحت متوسط ٢٠ (${fmt(last(s20))}) ومتوسط ٢٠ تحت متوسط ٥٠ (${fmt(last(s50))}).`, 'Downtrend: price < SMA20 < SMA50.');
  else add('trend', 'neu', 'السهم في نطاق عرضي: المتوسطات متشابكة ومفيش اتجاه واضح.', 'Sideways: averages are tangled.');
  if (prev(s20) && prev(s50)) {
    if (prev(s20) <= prev(s50) && last(s20) > last(s50)) add('cross', 'pos', 'تقاطع ذهبي جديد: متوسط ٢٠ قطع متوسط ٥٠ لفوق.', 'Fresh golden cross (20 over 50).');
    if (prev(s20) >= prev(s50) && last(s20) < last(s50)) add('cross', 'neg', 'تقاطع مميت جديد: متوسط ٢٠ قطع متوسط ٥٠ لتحت.', 'Fresh death cross (20 under 50).');
  }
  const rv = last(R);
  if (rv != null) {
    if (rv >= 70) add('rsi', 'neg', `مؤشر القوة النسبية ${fmt(rv, 0)}: تشبع شرائي — الصعود ممكن يكمّل، بس المخاطرة أعلى وتصحيح وارد.`, `RSI ${rv.toFixed(0)}: overbought.`);
    else if (rv <= 30) add('rsi', 'pos', `مؤشر القوة النسبية ${fmt(rv, 0)}: تشبع بيعي — البيع مبالغ فيه، بس ده مش إشارة شراء لوحده.`, `RSI ${rv.toFixed(0)}: oversold.`);
    else add('rsi', 'neu', `مؤشر القوة النسبية ${fmt(rv, 0)}: منطقة محايدة.`, `RSI ${rv.toFixed(0)}: neutral.`);
  }
  if (last(M.hist) != null && prev(M.hist) != null) {
    if (prev(M.hist) <= 0 && last(M.hist) > 0) add('macd', 'pos', 'الماكد قطع خط الإشارة لفوق: الزخم بيتحسن.', 'MACD crossed above signal.');
    else if (prev(M.hist) >= 0 && last(M.hist) < 0) add('macd', 'neg', 'الماكد قطع خط الإشارة لتحت: الزخم بيضعف.', 'MACD crossed below signal.');
    else add('macd', last(M.hist) > 0 ? 'pos' : 'neg', `الماكد ${last(M.hist) > 0 ? 'فوق' : 'تحت'} خط الإشارة (${last(M.hist) > 0 ? 'زخم إيجابي' : 'زخم سلبي'}).`, `MACD ${last(M.hist) > 0 ? 'above' : 'below'} signal.`);
  }
  if (last(B.up) != null) {
    const width = (last(B.up) - last(B.lo)) / last(B.mid);
    const widths = B.up.map((u, i) => (u != null ? (u - B.lo[i]) / B.mid[i] : null)).filter((x) => x != null).slice(-120);
    if (price > last(B.up)) add('bb', 'neg', 'السعر برّه الحد العلوي لبولينجر: حركة ممتدة — غالبًا بيرجع جوه النطاق.', 'Price above upper Bollinger band.');
    else if (price < last(B.lo)) add('bb', 'pos', 'السعر تحت الحد السفلي لبولينجر: هبوط ممتد.', 'Price below lower Bollinger band.');
    if (widths.length > 30 && width <= Math.min(...widths) * 1.15) add('squeeze', 'neu', 'انضغاط بولينجر: التذبذب في أقل مستوياته — حركة كبيرة جاية غالبًا (الاتجاه مش معروف).', 'Bollinger squeeze: a big move is likely.');
  }
  const vr = last(v20) ? last(vols) / last(v20) : 1;
  if (vr >= 2) add('vol', bars.at(-1).c >= bars.at(-1).o ? 'pos' : 'neg', `أحجام آخر جلسة ${fmt(vr, 1)}× المتوسط: فيه حد كبير داخل أو خارج.`, `Last volume ${vr.toFixed(1)}× average.`);
  if (lv.resistance && lv.resistance / price - 1 < 0.02) add('res', 'neg', `السعر قريب من مقاومة ${fmt(lv.resistance)} (اتلمست ${lv.resistanceTouches} مرات).`, `Near resistance ${lv.resistance}.`);
  if (lv.support && price / lv.support - 1 < 0.02) add('sup', 'pos', `السعر قريب من دعم ${fmt(lv.support)} (اتلمس ${lv.supportTouches} مرات).`, `Near support ${lv.support}.`);
  const score = sig.reduce((s, x) => s + (x.tone === 'pos' ? 1 : x.tone === 'neg' ? -1 : 0), 0);
  return {
    bars, price, sma20: s20, sma50: s50, sma100: s100, rsi: R, macd: M, boll: B, atr: A, volSma: v20,
    last: { sma20: last(s20), sma50: last(s50), sma100: last(s100), rsi: rv, macd: last(M.line), signal: last(M.signal), hist: last(M.hist), atr: last(A), atrPct: last(A) / price, bbUp: last(B.up), bbLo: last(B.lo), volRatio: vr },
    trend, levels: lv, hi, lo, fromHi: price / hi - 1, fromLo: price / lo - 1,
    ret: { d5: cl.length > 5 ? price / cl.at(-6) - 1 : 0, d20: cl.length > 20 ? price / cl.at(-21) - 1 : 0, d60: cl.length > 60 ? price / cl.at(-61) - 1 : 0 },
    signals: sig, score,
    stop: lv.support ? tick(Math.min(lv.support * 0.985, price - 1.5 * last(A))) : tick(price - 2 * last(A)),
  };
}

// ------------------------------------------------------------------ what the company does
const SEC = {
  banks: { act: 'بنك تجاري شامل: ودائع وقروض للأفراد والشركات، كروت، تمويل تجارة خارجية، وأذون خزانة.', seg: [['قروض الشركات', 0.42], ['التجزئة المصرفية', 0.28], ['الخزانة والأوراق المالية', 0.22], ['خدمات ورسوم', 0.08]], units: 'فرع', unitN: [80, 240], emp: [4000, 12000], clients: 'أفراد وشركات كبيرة ومتوسطة وجهات حكومية', inputs: 'الودائع (تكلفة التمويل) — أي تغيير في فايدة المركزي بيأثر على الهامش', kpi: ['صافي هامش العائد NIM', 'القروض المتعثرة NPL', 'كفاية رأس المال CAR', 'القروض إلى الودائع'], risks: ['ارتفاع القروض المتعثرة لو الاقتصاد بطّأ', 'تركز في أذون الخزانة الحكومية', 'تغير الفايدة بيضغط على الهامش'] },
  financials: { act: 'بنك استثمار: سمسرة، إدارة أصول وصناديق، ترويج وتغطية اكتتابات، وتمويل غير مصرفي.', seg: [['السمسرة', 0.35], ['إدارة الأصول', 0.2], ['بنك الاستثمار والاستشارات', 0.2], ['التمويل غير المصرفي', 0.25]], units: 'مكتب', unitN: [8, 30], emp: [600, 2500], clients: 'مستثمرين أفراد ومؤسسات وصناديق أجنبية', inputs: 'أحجام التداول في البورصة — لما السوق ينشط الإيرادات بتقفز', kpi: ['حصة سوقية في التداول', 'أصول تحت الإدارة', 'محفظة التمويل'], risks: ['إيراداتها دورية جدًا مع نشاط السوق', 'مخاطر ائتمان في التمويل', 'منافسة تطبيقات العمولة المنخفضة'] },
  real_estate: { act: 'تطوير عقاري: شراء أراضي، تصميم وبيع وحدات سكنية وتجارية بالتقسيط، وتسليم بعد ٣–٥ سنين.', seg: [['مبيعات سكنية', 0.68], ['وحدات تجارية وإدارية', 0.17], ['إيجارات وفنادق', 0.08], ['إدارة مرافق', 0.07]], units: 'مشروع', unitN: [5, 22], emp: [800, 4000], clients: 'أفراد مصريين وعاملين بالخارج (بالدولار)', inputs: 'أسعار الأراضي والحديد والأسمنت والعمالة', kpi: ['المبيعات التعاقدية', 'رصيد الأراضي', 'نسبة التحصيل من الأقساط'], risks: ['التسليم متأخر عن البيع: التضخم بياكل هامش الوحدات المتباعة', 'الأقساط الطويلة بتولّد أرباح على الورق قبل الكاش', 'الاعتماد على تمويل بنكي'] },
  fertilizers: { act: 'إنتاج أسمدة نيتروجينية (يوريا ونترات) وأمونيا وتصدير أغلبها.', seg: [['يوريا', 0.55], ['أمونيا', 0.25], ['نترات', 0.15], ['أخرى', 0.05]], units: 'خط إنتاج', unitN: [2, 6], emp: [1200, 3500], clients: 'تصدير لأوروبا وأمريكا اللاتينية + حصة إلزامية للسوق المحلي بسعر مدعوم', inputs: 'الغاز الطبيعي (٦٠–٧٠٪ من التكلفة) بسعر حكومي', kpi: ['سعر اليوريا العالمي', 'سعر الغاز', 'معدل تشغيل المصانع'], risks: ['تغيير سعر الغاز أو تخفيض الإمدادات في الصيف', 'أسعار عالمية متقلبة', 'رسوم تصدير'] },
  tobacco: { act: 'تصنيع وتوزيع سجاير ومعسّل، مع حقوق تصنيع لعلامات عالمية.', seg: [['سجاير شعبية', 0.6], ['سجاير فاخرة', 0.22], ['معسل', 0.13], ['تصنيع للغير', 0.05]], units: 'مصنع', unitN: [1, 3], emp: [6000, 13000], clients: 'سوق محلي واسع عن طريق موزعين', inputs: 'دخان مستورد (بالدولار) وورق وفلاتر', kpi: ['حجم المبيعات بالعلبة', 'زيادات الأسعار الرسمية', 'ضريبة القيمة'], risks: ['زيادات الضرايب', 'التهريب والمنتجات المقلدة', 'تكلفة الدخان المستورد'] },
  telecom: { act: 'شركة اتصالات: موبايل، إنترنت منزلي، خطوط شركات، وبنية تحتية للأبراج.', seg: [['خدمات الموبايل', 0.45], ['الإنترنت المنزلي', 0.3], ['حلول الشركات', 0.15], ['جملة وتجوال', 0.1]], units: 'برج', unitN: [3000, 9000], emp: [5000, 15000], clients: 'ملايين المشتركين والشركات', inputs: 'رسوم التراخيص والترددات ومعدات مستوردة بالدولار', kpi: ['عدد المشتركين', 'متوسط الإيراد لكل مشترك ARPU', 'الإنفاق الرأسمالي إلى الإيرادات'], risks: ['إنفاق رأسمالي ضخم دايمًا', 'معدات مستوردة بالدولار', 'تسعير خاضع للجهة المنظمة'] },
  basic_resources: { act: 'حديد تسليح ومسطحات: صهر الخردة والحديد المختزل في أفران القوس الكهربي، صب البيليت، ثم الدرفلة لأسياخ ولفائف.', seg: [['حديد تسليح', 0.7], ['مسطحات', 0.2], ['بيليت وخردة', 0.1]], units: 'مصنع', unitN: [1, 4], emp: [2000, 7000], clients: 'مقاولين وتجار حديد ومشروعات حكومية', inputs: 'خام وخردة مستوردة وكهرباء وغاز', kpi: ['سعر الطن', 'هامش الطن', 'الطاقة المستغلة'], risks: ['دورة البناء', 'تكلفة الطاقة', 'إغراق مستورد'] },
  building: { act: 'إنتاج أسمنت رمادي وأبيض وخرسانة جاهزة: تكسير الحجر الجيري وحرقه في أفران الكلنكر وطحنه وتعبئته، مع تصدير الفائض.', seg: [['أسمنت رمادي', 0.75], ['أسمنت أبيض', 0.1], ['خرسانة جاهزة', 0.15]], units: 'خط', unitN: [2, 6], emp: [1000, 3000], clients: 'مقاولين وتجار', inputs: 'فحم وطاقة', kpi: ['الطاقة الإنتاجية', 'سعر الطن'], risks: ['فائض المعروض', 'نظام حصص الإنتاج', 'سعر الفحم'] },
  chemicals: { act: 'بتروكيماويات: تحويل الغاز ومشتقات البترول لبولي إيثيلين وبولي بروبلين ومواد وسيطة بتتباع لمصانع البلاستيك والتعبئة.', seg: [['بولي إيثيلين', 0.5], ['مواد وسيطة', 0.3], ['تصدير', 0.2]], units: 'وحدة إنتاج', unitN: [2, 8], emp: [800, 2500], clients: 'مصانع بلاستيك وتعبئة', inputs: 'غاز ومشتقات بترول', kpi: ['فرق السعر بين المنتج والخام', 'معدل التشغيل'], risks: ['أسعار عالمية', 'توقفات صيانة'] },
  food: { act: 'صناعات غذائية: ألبان وعصاير وسناكس ومخبوزات معبأة.', seg: [['ألبان', 0.4], ['عصاير', 0.25], ['سناكس ومخبوزات', 0.25], ['تصدير', 0.1]], units: 'مصنع', unitN: [2, 7], emp: [2500, 9000], clients: 'سوبر ماركت ومحلات تجزئة وتصدير للخليج وأفريقيا', inputs: 'لبن خام وسكر وتعبئة (جزء مستورد)', kpi: ['حجم المبيعات', 'زيادات الأسعار', 'الهامش الإجمالي'], risks: ['تكلفة الخامات المستوردة', 'القدرة الشرائية', 'منافسة الماركات الرخيصة'] },
  transport: { act: 'نقل بحري ولوجستيات: تشغيل سفن ومحطات حاويات وتخزين.', seg: [['شحن بحري', 0.5], ['محطات حاويات', 0.3], ['تخزين ولوجستيات', 0.2]], units: 'سفينة', unitN: [4, 20], emp: [700, 2200], clients: 'مصدّرين ومستوردين وخطوط ملاحية', inputs: 'وقود السفن وأسعار الشحن العالمية', kpi: ['أسعار الشحن', 'معدل تشغيل الأسطول'], risks: ['تقلب أسعار الشحن', 'التوترات في الممرات الملاحية'] },
  healthcare: { act: 'رعاية صحية ودواء: مصانع أدوية بتنتج أقراص وحقن، ومستشفيات خاصة، وسلسلة معامل تحاليل وأشعة.', seg: [['أدوية', 0.5], ['مستشفيات', 0.3], ['معامل وأشعة', 0.2]], units: 'مستشفى/مصنع', unitN: [2, 12], emp: [1500, 6000], clients: 'مرضى وشركات تأمين وجهات حكومية', inputs: 'مواد خام دوائية مستوردة بالدولار', kpi: ['تسعير الدواء الرسمي', 'إشغال الأسرّة'], risks: ['التسعير الجبري للدواء', 'تكلفة الخام بالدولار'] },
  industrials: { act: 'صناعات هندسية: كابلات كهربا ونحاس، محولات توزيع، ولوحات ومعدات لشبكات الكهربا والمشروعات الصناعية.', seg: [['كابلات', 0.5], ['محولات', 0.3], ['خدمات', 0.2]], units: 'مصنع', unitN: [1, 5], emp: [800, 3000], clients: 'شركات كهرباء ومقاولين', inputs: 'نحاس وألومنيوم', kpi: ['سعر النحاس', 'أوامر التوريد'], risks: ['مستحقات متأخرة عند جهات حكومية', 'سعر النحاس'] },
  textiles: { act: 'غزل ونسيج وملابس جاهزة: من حلج القطن وغزله لخيوط، لنسج الأقمشة وصباغتها، لتفصيل ملابس للتصدير والسوق المحلي.', seg: [['غزل', 0.45], ['نسيج', 0.35], ['ملابس', 0.2]], units: 'مصنع', unitN: [1, 4], emp: [3000, 12000], clients: 'مصدّرين وتجار محليين', inputs: 'قطن وخيوط صناعية', kpi: ['الطاقة المستغلة', 'تكلفة القطن'], risks: ['ماكينات قديمة', 'عمالة كبيرة', 'منافسة آسيوية'] },
  construction: { act: 'مقاولات: تنفيذ طرق وكباري وأنفاق ومحطات مياه ومباني لحساب الحكومة والمطورين، وبتقبض بمستخلصات على مراحل.', seg: [['بنية تحتية', 0.55], ['مباني', 0.3], ['خدمات هندسية', 0.15]], units: 'مشروع جاري', unitN: [10, 40], emp: [3000, 15000], clients: 'جهات حكومية ومطورين', inputs: 'حديد وأسمنت وعمالة', kpi: ['حجم الأعمال المتعاقد عليها (Backlog)', 'التحصيل'], risks: ['تأخر المستخلصات', 'ارتفاع الخامات في عقود ثابتة السعر'] },
  tech: { act: 'تكنولوجيا: شبكة مدفوعات إلكترونية وماكينات نقاط بيع، برمجيات محاسبة وموارد بشرية للشركات، وخدمات سحابية بالاشتراك.', seg: [['مدفوعات', 0.5], ['برمجيات للشركات', 0.3], ['خدمات سحابية', 0.2]], units: 'نقطة بيع (بالألف)', unitN: [20, 120], emp: [400, 2000], clients: 'تجار وبنوك وشركات', inputs: 'مبرمجين ومعدات', kpi: ['قيمة المعاملات', 'عدد العملاء النشطين'], risks: ['منافسة شرسة', 'تكلفة النمو'] },
  insurance: { act: 'تأمين: وثائق طبية وسيارات وممتلكات وحياة؛ بتحصّل الأقساط مقدمًا وتستثمرها في سندات وودائع لحد ما تدفع التعويضات.', seg: [['تأمين طبي', 0.35], ['سيارات', 0.3], ['ممتلكات', 0.2], ['حياة', 0.15]], units: 'فرع', unitN: [20, 70], emp: [600, 2500], clients: 'أفراد وشركات', inputs: 'المطالبات والتعويضات', kpi: ['النسبة المجمعة Combined ratio', 'عائد الاستثمارات'], risks: ['ارتفاع المطالبات مع التضخم', 'عائد المحفظة'] },
  education: { act: 'تعليم خاص: سلسلة مدارس دولية ولغات، وجامعة خاصة بكليات طب وهندسة وإدارة أعمال، ومصاريفها بتتحصل مقدمًا كل سنة.', seg: [['مدارس', 0.55], ['جامعة', 0.4], ['خدمات', 0.05]], units: 'مدرسة/كلية', unitN: [4, 20], emp: [1500, 5000], clients: 'أسر الطبقة المتوسطة والعليا', inputs: 'مرتبات المدرسين', kpi: ['عدد الطلاب', 'زيادة المصاريف الدراسية'], risks: ['سقف زيادة المصاريف من الوزارة'] },
  tourism: { act: 'سياحة وفنادق: منتجعات على البحر الأحمر وفنادق في القاهرة والأقصر، والإيرادات أغلبها بالدولار من السياح.', seg: [['غرف', 0.6], ['أطعمة ومشروبات', 0.3], ['أخرى', 0.1]], units: 'فندق', unitN: [3, 14], emp: [1500, 5000], clients: 'سياح أوروبيين وعرب ومصريين', inputs: 'عمالة وطاقة', kpi: ['نسبة الإشغال', 'متوسط سعر الغرفة بالدولار'], risks: ['الأحداث الإقليمية', 'موسمية'] },
  energy: { act: 'طاقة: توصيل وتوزيع الغاز الطبيعي للبيوت والمصانع، ومحطات طاقة شمسية ورياح بتبيع الكهربا بعقود طويلة لشركة النقل.', seg: [['توزيع غاز', 0.6], ['طاقة شمسية ورياح', 0.3], ['خدمات', 0.1]], units: 'محطة', unitN: [3, 15], emp: [600, 2500], clients: 'منازل ومصانع وشركة الكهرباء', inputs: 'غاز ومعدات مستوردة', kpi: ['التوصيلات الجديدة', 'الطاقة المركبة بالميجاوات'], risks: ['تسعير منظم', 'مستحقات حكومية'] },
  retail: { act: 'تجزئة: سلسلة سوبر ماركت وهايبر ماركت ومحلات أجهزة منزلية، وتطبيق توصيل للبيوت، وبتشتغل بهامش صغير ودوران سريع للمخزون.', seg: [['سوبر ماركت', 0.7], ['أجهزة', 0.2], ['أونلاين', 0.1]], units: 'فرع', unitN: [40, 200], emp: [3000, 12000], clients: 'المستهلك المصري', inputs: 'بضاعة (جزء مستورد)', kpi: ['مبيعات الفروع المماثلة', 'دوران المخزون'], risks: ['القدرة الشرائية', 'إيجارات الفروع'] },
};
const PLACES = ['العاشر من رمضان', 'السادات', '٦ أكتوبر', 'برج العرب', 'العين السخنة', 'دمياط', 'أسيوط', 'العبور', 'بدر', 'الإسماعيلية', 'بني سويف', 'قنا', 'المنيا', 'السويس'];
const MM_FIRMS = ['النيل لصناعة السوق', 'برج القاهرة للسيولة', 'الدلتا كابيتال ماركتس', 'أطلس لتوفير السيولة'];
const peopleRng = (rng, female) => `${rng.pick(female ? FIRST_F : FIRST_M)} ${rng.pick(FAMILY)}`;

/** The company's business profile, market maker and investor-relations contact. Deterministic. */
export function profile(c, companies = []) {
  const rng = new RNG(`profile:${c.symbol}`);
  const s = SEC[c.sector] || SEC.food;
  const d = dossier(c);
  const y = d.statements.at(-1);
  const segs = s.seg.map(([n, w]) => [n, w * rng.range(0.8, 1.2)]);
  const tot = segs.reduce((a, x) => a + x[1], 0);
  const units = rng.int(s.unitN[0], s.unitN[1]);
  const sites = Array.from({ length: Math.min(4, Math.max(1, Math.round(units / Math.max(1, s.unitN[1] / 4)))) }, () => rng.pick(PLACES)).filter((x, i, a) => a.indexOf(x) === i);
  const peers = companies.filter((x) => x.sector === c.sector && x.symbol !== c.symbol).map((x) => x.symbol);
  const liquid = (c.liquidity || 3) >= 7;
  const founded = 1958 + rng.int(0, 52);
  const listed = Math.max(founded + 3, 1996 + rng.int(0, 26));
  const people = [...d.board, ...d.mgmt];
  const irP = d.mgmt.find((m) => /علاقات المستثمرين/.test(m.role_ar));
  const mmFemale = rng.chance(0.3), irFemale = rng.chance(0.5);
  const mm = liquid ? null : {
    firm: rng.pick(MM_FIRMS), trader: peopleRng(rng, mmFemale), female: mmFemale,
    maxSpread: rng.pick([0.01, 0.015, 0.02]), minQuote: Math.round(rng.range(80, 300) * 1000 / Math.max(0.3, c.price)) * 1,
    since: 2019 + rng.int(0, 5), presence: rng.pick([0.75, 0.8, 0.85]),
  };
  return {
    activity: s.act,
    segments: segs.map(([n, w]) => ({ name: n, share: w / tot, revenue: (y.revenue || y.operatingIncome || 0) * (w / tot) })),
    units: { n: units, label: s.units }, sites,
    employees: rng.int(s.emp[0], s.emp[1]),
    founded, listed,
    hq: rng.pick(['القاهرة', 'الجيزة', 'الإسكندرية', 'القاهرة الجديدة', 'الشيخ زايد']),
    exportPct: c.fundamentals.revenueUsdPct ?? 0,
    clients: s.clients, inputs: s.inputs, kpis: s.kpi, risks: s.risks,
    peers,
    ceo: people.find((m) => /التنفيذي|العضو المنتدب/.test(m.role_ar))?.full,
    cfo: people.find((m) => /المالي/.test(m.role_ar))?.full,
    chair: people.find((m) => /رئيس مجلس/.test(m.role_ar))?.full,
    mm, liquid,
    ir: { name: irP ? `${irP.first} ${irP.family}` : peopleRng(rng, irFemale), female: irP ? FIRST_F.includes(irP.first) : irFemale, email: `ir@${c.symbol.toLowerCase()}.example` },
    freeFloat: c.freeFloat,
  };
}

// ------------------------------------------------------------------ valuation
/** Peer multiples, Graham number, dividend discount and a 5-year DCF. k and g in decimals. */
export function valuation(c, companies, { k = null, g = null, tg = 0.06, rate = 0.25 } = {}) {
  const d = dossier(c), r = ratios(c, d, c.price);
  const y = d.statements.at(-1);
  const sh = c.shares;
  const peers = companies.filter((x) => x.sector === c.sector && x.symbol !== c.symbol);
  const pr = peers.map((x) => { const dx = dossier(x); return { s: x.symbol, ...ratios(x, dx, x.price) }; });
  const mPe = median(pr.map((x) => (x.pe > 0 ? x.pe : null))), mPb = median(pr.map((x) => x.pb)), mEv = median(pr.map((x) => (x.evEbitda > 0 ? x.evEbitda : null)));
  const eps = y.eps, bvps = y.equity / sh;
  const out = { peers: pr, med: { pe: mPe, pb: mPb, evEbitda: mEv }, eps, bvps, dps: y.dps, methods: [] };
  if (mPe && eps > 0) out.methods.push({ id: 'pe', ar: 'مكرر ربحية القطاع × ربح السهم', value: mPe * eps });
  if (mPb && bvps > 0) out.methods.push({ id: 'pb', ar: 'مضاعف دفتري القطاع × القيمة الدفترية للسهم', value: mPb * bvps });
  if (mEv && y.ebitda > 0) out.methods.push({ id: 'ev', ar: 'EV/EBITDA القطاع (ناقص صافي الدين)', value: (mEv * y.ebitda - (r.netDebt || 0)) / sh });
  if (eps > 0 && bvps > 0) out.methods.push({ id: 'graham', ar: 'رقم جراهام √(٢٢٫٥ × ربح × دفترية)', value: Math.sqrt(22.5 * eps * bvps) });
  const ke = k ?? rate + 0.06; // cost of equity ≈ risk-free (CBE) + equity risk premium
  const gr = g ?? clamp(r.growth ?? 0.12, 0.03, 0.22);
  out.k = ke; out.g = gr; out.tg = tg;
  if (y.dps > 0 && ke > tg) out.methods.push({ id: 'ddm', ar: `خصم التوزيعات (جوردن): كوبون × (١+g) ÷ (k − g) بنمو طويل ${Math.round(tg * 100)}٪`, value: (y.dps * (1 + tg)) / (ke - tg) });
  if (y.fcf != null && !d.bank) {
    let pv = 0, f = y.fcf;
    const rows = [];
    for (let t = 1; t <= 5; t++) { f *= 1 + gr * (1 - (t - 1) * 0.15); const p = f / (1 + ke) ** t; pv += p; rows.push({ t, fcf: f, pv: p }); }
    const tv = ke > tg ? (f * (1 + tg)) / (ke - tg) : 0;
    const pvTv = tv / (1 + ke) ** 5;
    const eqv = pv + pvTv - (r.netDebt || 0);
    out.dcf = { rows, tv, pvTv, pv, netDebt: r.netDebt || 0, equity: eqv, perShare: eqv / sh };
    if (y.fcf > 0) out.methods.push({ id: 'dcf', ar: `التدفقات المخصومة ٥ سنين (k=${(ke * 100).toFixed(1)}٪، g=${(gr * 100).toFixed(0)}٪)`, value: eqv / sh });
  }
  const vals = out.methods.map((m) => m.value).filter((v) => v > 0 && isFinite(v));
  out.range = vals.length ? { lo: Math.min(...vals), mid: median(vals), hi: Math.max(...vals) } : null;
  out.upside = out.range ? out.range.mid / c.price - 1 : null;
  return out;
}

// ------------------------------------------------------------------ licensing exams
export const EXAMS = {
  1: { ar: 'المستوى ١ — أساسيات السوق', en: 'L1 — Market basics', fee: 300, pass: 0.75, n: 8, xp: 80 },
  2: { ar: 'المستوى ٢ — قراءة القوائم المالية', en: 'L2 — Financial statements', fee: 600, pass: 0.75, n: 8, xp: 120 },
  3: { ar: 'المستوى ٣ — التحليل الفني', en: 'L3 — Technical analysis', fee: 900, pass: 0.75, n: 8, xp: 160 },
  4: { ar: 'المستوى ٤ — التقييم والديون', en: 'L4 — Valuation & debt', fee: 1500, pass: 0.8, n: 8, xp: 220 },
  5: { ar: 'المستوى ٥ — المحلل المعتمد (أخلاقيات ورقابة)', en: 'L5 — Chartered analyst (ethics & surveillance)', fee: 2500, pass: 0.85, n: 10, xp: 320 },
};
export function examLevel(career) { const e = career.exams || {}; let l = 0; for (let i = 1; i <= 5; i++) if (e[i]?.passed) l = i; else break; return l; }

/** Shuffle options and keep track of the right one; numeric distractors around the answer. */
function mc(rng, q, right, wrongs, explain) {
  const opts = [right, ...wrongs.filter((w) => w !== right)].slice(0, 4);
  for (let i = opts.length - 1; i > 0; i--) { const j = rng.int(0, i); [opts[i], opts[j]] = [opts[j], opts[i]]; }
  return { q, a: opts, ok: opts.indexOf(right), explain };
}
const numOpts = (rng, v, d = 2, spread = [0.6, 0.8, 1.25, 1.5]) => { const w = rng.pick([[spread[0], spread[2]], [spread[1], spread[3]], [spread[0], spread[1]], [spread[2], spread[3]]]); return [fmt(v * w[0], d), fmt(v * w[1], d), fmt(v * (w[0] + w[1]) / 2 === v ? v * 1.1 : v * (spread[1] + spread[2]) / 2 * 0.93, d)]; };

const STATIC_Q = {
  1: [
    ['بعت أسهم النهارده. الفلوس تقدر تسحبها للبنك إمتى (في اللعبة)؟', ['بعد التسوية T+1', 'فورًا', 'بعد أسبوع', 'آخر الشهر'], 0, 'حصيلة البيع بتتاح للشراء فورًا بس متتسحبش غير بعد التسوية.'],
    ['السهم وصل للحد الأعلى للسعر في الجلسة. أمر شراء بسعر السوق هيحصل له إيه غالبًا؟', ['ممكن ميتنفذش لأن مفيش بايعين عند الحد', 'هيتنفذ بسعر أعلى من الحد', 'هيتلغي البيع كله', 'هيتنفذ بسعر الافتتاح'], 0, 'عند الحد الأعلى بيتراكم طلب ومفيش عرض — مش هيتنفذ فوق الحد.'],
    ['إيه أهم فرق بين أمر محدد السعر وأمر بسعر السوق؟', ['المحدد بيحميك من سعر وحش بس ممكن ميتنفذش', 'السوق أرخص في العمولة', 'المحدد بيتنفذ دايمًا', 'مفيش فرق'], 0, 'الأمر المحدد = تحكم في السعر مقابل عدم ضمان التنفيذ.'],
    ['يوم الاستحقاق (بدون كوبون) سعر السهم المرجعي…', ['بيتعدل بالنقص بقيمة الكوبون تقريبًا', 'بيزيد بقيمة الكوبون', 'مبيتغيرش', 'بيتوقف التداول'], 0, 'القيمة بتنتقل من السهم لجيبك كوبون.'],
    ['العمولة ١٪ شراء و١٪ بيع تقريبًا (شاملة كل الرسوم). عشان تتعادل لازم السهم يطلع قد إيه تقريبًا؟', ['حوالي ٢٪', '١٪', 'نص في المية', 'مش لازم يطلع'], 0, 'بتدفع على الرجلين: الشراء والبيع.'],
    ['حد عرض عليك "أشتري لك على حسابي لحد ما حسابك يتفتح". ده…', ['ممنوع ومخاطرة عليك', 'عادي ومنتشر', 'أفضل من الانتظار', 'مسموح لو قريبك'], 0, 'التداول لحساب الغير من غير توكيل رسمي مخالفة.'],
    ['المزاد اللي قبل الفتح بيحدد إيه؟', ['سعر الافتتاح اللي بيعظّم الكمية المنفذة', 'سعر الإقفال', 'الحدود السعرية', 'العمولة'], 0, 'سعر التوازن في المزاد = أكبر كمية ممكن تتنفذ.'],
  ],
  5: [
    ['قريبك في مجلس الإدارة قالك إن في عرض استحواذ هيتعلن. القرار الصح؟', ['متتداولش على السهم لحد الإفصاح الرسمي', 'تشتري كمية صغيرة', 'تقول لصاحبك يشتري', 'تشتري بالمارجن'], 0, 'معلومة جوهرية غير منشورة = تداول من الداخل، حتى لو الكمية صغيرة أو بحساب حد تاني.'],
    ['صانع سوق عرض يقفل لك السهم على سعر معين آخر الجلسة. ده اسمه…', ['التلاعب في سعر الإقفال (Marking the close)', 'صناعة سوق عادية', 'مزاد إقفال', 'تحوط'], 0, 'سعر الإقفال بيتحسب عليه تقييمات ومارجن — التحكم فيه تلاعب.'],
    ['حسابين بيبيعوا ويشتروا من بعض نفس الكمية ومن نفس الجهاز. ده غالبًا…', ['تداول صوري (Wash trading) لرسم أحجام', 'تحوط مشروع', 'صناعة سوق', 'مضاربة يومية عادية'], 0, 'نفس المستفيد على الطرفين = حجم وهمي.'],
    ['"خبير" بيشتري السهم ساعة قبل بوست بيقول فيه "أنا مش داخل" وبيبيع في أول نص ساعة. ده…', ['Scalping — تلاعب بالتوصيات', 'تحليل فني', 'استثمار طويل', 'مسموح لو مذكور إنها مش توصية'], 0, 'التوصية وهو ماسك السهم ومخبّي = تضارب مصالح وتلاعب.'],
    ['ارتفاع ٨٪ بأحجام ٤× بس السبب مراجعة مؤشر عالمي معلنة مسبقًا. الإجراء الصح للمفتش؟', ['حفظ — إنذار كاذب', 'إحالة للنيابة', 'إيقاف كل الحسابات', 'غرامة على صانع السوق'], 0, 'مش كل حجم كبير تلاعب. الاتهام الغلط ليه تمن.'],
    ['مسؤول علاقات المستثمرين ينفع يقول لمحلل واحد رقم الأرباح قبل نشرها؟', ['لا — الإفصاح لازم يكون للكل في نفس الوقت', 'آه لو المحلل مشهور', 'آه بعد الساعة ٢', 'آه لو مكتوب سري'], 0, 'العدالة في الإفصاح: المعلومة الجوهرية للكل مرة واحدة.'],
    ['عندك محفظة عملاء ومعاك رأي سلبي في سهم ماسكه شخصيًا. الأصح؟', ['تفصح عن تضارب المصالح', 'تبيع قبل ما تنشر التحليل', 'متقولش حاجة', 'تشتري أكتر'], 0, 'الإفصاح عن تضارب المصالح أساس.'],
  ],
};

/** Generate an exam paper for a level from the career's real data. Deterministic per seed. */
export function makeExam(career, level, seed) {
  const rng = new RNG(`${career.seed}:exam:${level}:${seed}`);
  const cs = career.market.companies;
  const nonBank = cs.filter((c) => c.sector !== 'banks');
  const qs = [];
  const E = EXAMS[level];
  const gen = [];
  if (level === 1) {
    for (const s of STATIC_Q[1]) gen.push(() => mc(rng, s[0], s[1][s[2]], s[1].filter((_, i) => i !== s[2]), s[3]));
    gen.push(() => { const c = rng.pick(cs); const lots = rng.int(2, 9) * 100; const v = lots * c.price; return mc(rng, `اشتريت ${lots} سهم ${c.symbol} بسعر ${fmt(c.price)} ج. قيمة الصفقة قبل المصاريف؟`, fmt(v, 0), numOpts(rng, v, 0), 'الكمية × السعر.'); });
  }
  if (level === 2) {
    gen.push(() => { const c = rng.pick(nonBank); const y = dossier(c).statements.at(-1); const v = c.price / y.eps; return mc(rng, `${c.symbol}: السعر ${fmt(c.price)} ج وربحية السهم آخر سنة ${fmt(y.eps, 3)} ج. مكرر الربحية؟`, fmt(v, 1), numOpts(rng, v, 1), 'P/E = السعر ÷ ربحية السهم.'); });
    gen.push(() => { const c = rng.pick(nonBank); const y = dossier(c).statements.at(-1); const v = y.currentAssets / y.currentLiabilities; return mc(rng, `${c.symbol}: أصول متداولة ${fmt(y.currentAssets / 1e6, 0)} مليون والتزامات متداولة ${fmt(y.currentLiabilities / 1e6, 0)} مليون. نسبة التداول؟`, fmt(v, 2), numOpts(rng, v, 2), 'نسبة التداول = الأصول المتداولة ÷ الالتزامات المتداولة.'); });
    gen.push(() => { const c = rng.pick(nonBank.filter((x) => dossier(x).statements.at(-1).interest > 0)); const y = dossier(c).statements.at(-1); const v = y.ebit / y.interest; return mc(rng, `${c.symbol}: الربح التشغيلي ${fmt(y.ebit / 1e6, 0)} مليون ومصروف الفوايد ${fmt(y.interest / 1e6, 0)} مليون. تغطية الفوايد؟`, fmt(v, 1) + '×', numOpts(rng, v, 1).map((x) => x + '×'), 'التغطية = EBIT ÷ الفوايد. أقل من ١٫٥ خطر.'); });
    gen.push(() => { const c = rng.pick(nonBank); const y = dossier(c).statements.at(-1); const v = y.cfo - y.capex; return mc(rng, `${c.symbol}: التدفق من التشغيل ${fmt(y.cfo / 1e6, 0)} مليون والإنفاق الرأسمالي ${fmt(y.capex / 1e6, 0)} مليون. التدفق النقدي الحر (مليون)؟`, fmt(v / 1e6, 0), [fmt((y.cfo + y.capex) / 1e6, 0), fmt(y.netIncome / 1e6, 0), fmt((v * 0.7) / 1e6, 0)], 'FCF = CFO − Capex.'); });
    gen.push(() => { const c = rng.pick(nonBank); const y = dossier(c).statements.at(-1); const v = y.netIncome / y.revenue; return mc(rng, `${c.symbol}: إيرادات ${fmt(y.revenue / 1e6, 0)} مليون وصافي ربح ${fmt(y.netIncome / 1e6, 0)} مليون. هامش صافي الربح؟`, fmt(v * 100, 1) + '٪', numOpts(rng, v * 100, 1).map((x) => x + '٪'), 'الهامش = صافي الربح ÷ الإيرادات.'); });
    gen.push(() => { const four = rng.pick([nonBank.slice(0, 8), nonBank.slice(8, 16), nonBank.slice(16, 24), nonBank.slice(-8)]).slice(0, 4); const sc = four.map((c) => ({ s: c.symbol, v: ratios(c, dossier(c), c.price).nde ?? -1 })); const best = sc.reduce((a, b) => (b.v > a.v ? b : a)); return mc(rng, `مين أعلى مديونية (صافي دين ÷ حقوق ملكية) بين: ${four.map((c) => c.symbol).join('، ')}؟ (افتح ملفاتهم)`, best.s, sc.filter((x) => x.s !== best.s).map((x) => x.s), `الأعلى ${best.s} بنسبة ${fmt(best.v, 2)}.`); });
    gen.push(() => mc(rng, 'صافي ربح عالي سنة ورا سنة والتدفق من التشغيل ضعيف أو سالب. أقرب تفسير؟', 'أرباح على الورق: عملاء مش بيدفعوا أو مخزون متكدس', ['الشركة بتوزع كوبونات كبيرة', 'الشركة مفيهاش ديون', 'ده طبيعي في كل الشركات'], 'جودة الأرباح بتتقاس بتحولها لكاش.'));
    gen.push(() => mc(rng, 'الميزانية لازم تتوازن إزاي؟', 'الأصول = الالتزامات + حقوق المساهمين', ['الإيرادات = المصروفات', 'الأصول = حقوق المساهمين', 'الكاش = الأرباح'], 'معادلة الميزانية الأساسية.'));
  }
  if (level === 3) {
    const pickT = () => { const c = rng.pick(cs); return { c, t: technical(career, c.symbol) }; };
    gen.push(() => { const { c, t } = pickT(); const v = t.last.rsi; const right = v >= 70 ? 'تشبع شرائي' : v <= 30 ? 'تشبع بيعي' : 'منطقة محايدة'; return mc(rng, `مؤشر القوة النسبية RSI(14) لسهم ${c.symbol} الآن = ${fmt(v, 0)}. ده معناه؟`, right, ['تشبع شرائي', 'تشبع بيعي', 'منطقة محايدة', 'إشارة شراء مؤكدة'].filter((x) => x !== right), 'فوق ٧٠ تشبع شرائي، تحت ٣٠ تشبع بيعي.'); });
    gen.push(() => { const { c, t } = pickT(); const right = { up: 'صاعد', down: 'هابط', side: 'عرضي' }[t.trend]; return mc(rng, `${c.symbol}: السعر ${fmt(t.price)}، متوسط ٢٠ = ${fmt(t.last.sma20)}، متوسط ٥٠ = ${fmt(t.last.sma50)}. الاتجاه؟`, right, ['صاعد', 'هابط', 'عرضي', 'مستحيل تعرف'].filter((x) => x !== right), 'صاعد: السعر > م٢٠ > م٥٠. هابط: العكس. غير كده عرضي.'); });
    gen.push(() => mc(rng, 'متوسط ٢٠ يوم قطع متوسط ٥٠ يوم من تحت لفوق. ده اسمه؟', 'تقاطع ذهبي', ['تقاطع مميت', 'انضغاط بولينجر', 'تباعد سلبي'], 'Golden cross.'));
    gen.push(() => mc(rng, 'نطاقات بولينجر ضاقت لأقل مستوى في شهور. التفسير الأدق؟', 'التذبذب قليل وحركة كبيرة جاية غالبًا، والاتجاه مش معروف', ['السهم هيطلع أكيد', 'السهم هيقع أكيد', 'السهم اتوقف'], 'الانضغاط بيسبق الانفجار في أي اتجاه.'));
    gen.push(() => mc(rng, 'سعر كسر مستوى دعم مهم بأحجام ٣ أضعاف المتوسط. القراءة؟', 'كسر حقيقي غالبًا — الدعم ممكن يبقى مقاومة', ['فرصة شراء أكيدة', 'الأحجام ملهاش معنى', 'ده تقاطع ذهبي'], 'الكسر بأحجام عالية أصدق من الكسر بأحجام ضعيفة.'));
    gen.push(() => { const { c, t } = pickT(); const v = t.last.atr; return mc(rng, `${c.symbol}: متوسط المدى الحقيقي ATR(14) = ${fmt(v, 3)} ج والسعر ${fmt(t.price)}. وقف خسارة بمسافة ٢×ATR تحت السعر يبقى عند؟`, fmt(t.price - 2 * v, 2), [fmt(t.price - v, 2), fmt(t.price - 3 * v, 2), fmt(t.price - 0.5 * v, 2)], 'الوقف بمسافة مضاعفات ATR بيحترم تذبذب السهم.'); });
    gen.push(() => mc(rng, 'سهم بيطلع والـRSI بيعمل قمم أوطى من اللي قبلها. ده اسمه؟', 'تباعد سلبي — الزخم بيضعف', ['تباعد إيجابي', 'تأكيد للصعود', 'تشبع بيعي'], 'Bearish divergence.'));
    gen.push(() => mc(rng, 'سهم طلع ٣ أيام ليميت أب بأحجام ضخمة ومفيش إفصاح، والـRSI ٩٥. أهم قراءة؟', 'خطر تلاعب وتصريف — التحليل الفني لوحده مش كفاية', ['زخم قوي — اشتري', 'تقاطع ذهبي', 'دعم قوي'], 'المؤشرات الفنية ممكن تترسم بفلوس الشلة.'));
  }
  if (level === 4) {
    gen.push(() => { const c = rng.pick(nonBank.filter((x) => dossier(x).statements.at(-1).eps > 0)); const y = dossier(c).statements.at(-1); const b = y.equity / c.shares; const v = Math.sqrt(22.5 * y.eps * b); return mc(rng, `${c.symbol}: ربحية السهم ${fmt(y.eps, 3)} والقيمة الدفترية للسهم ${fmt(b, 2)}. رقم جراهام؟`, fmt(v, 2), numOpts(rng, v, 2), '√(٢٢٫٥ × EPS × BVPS).'); });
    gen.push(() => { const dps = rng.pick([1, 1.5, 2, 3]), k = rng.pick([0.2, 0.22, 0.25]), g = rng.pick([0.05, 0.07, 0.08]); const v = dps * (1 + g) / (k - g); return mc(rng, `كوبون ${dps} ج، ونمو دائم ${Math.round(g * 100)}٪، وتكلفة حقوق الملكية ${Math.round(k * 100)}٪. القيمة بنموذج جوردن؟`, fmt(v, 2), numOpts(rng, v, 2), 'D × (1+g) ÷ (k − g).'); });
    gen.push(() => { const c = rng.pick(nonBank); const r = ratios(c, dossier(c), c.price); const v = r.ev / 1e6; return mc(rng, `${c.symbol}: القيمة السوقية ${fmt(r.mcap / 1e6, 0)} مليون وصافي الدين ${fmt(r.netDebt / 1e6, 0)} مليون. قيمة المنشأة EV (مليون)؟`, fmt(v, 0), [fmt((r.mcap - r.netDebt) / 1e6, 0), fmt(r.mcap / 1e6, 0), fmt(v * 1.2, 0)], 'EV = القيمة السوقية + صافي الدين.'); });
    gen.push(() => mc(rng, 'شركة إيراداتها بالجنيه وعليها قرض كبير بالدولار. الجنيه اتخفض ٢٠٪. أول أثر محاسبي؟', 'خسائر فروق عملة وزيادة الدين بالجنيه', ['مكسب فروق عملة', 'مفيش أثر', 'الإيرادات تزيد ٢٠٪ فورًا'], 'الدين الدولاري بيتقيم بالسعر الجديد.'));
    gen.push(() => mc(rng, 'لما فايدة البنك المركزي تزيد ٢٪، تكلفة حقوق الملكية في نموذج DCF…', 'تزيد، والقيمة العادلة تقل', ['تقل والقيمة تزيد', 'متتأثرش', 'تزيد والقيمة تزيد'], 'العائد الخالي من المخاطر جزء من معدل الخصم.'));
    gen.push(() => { const c = rng.pick(nonBank.filter((x) => dossier(x).debt.length)); const debt = dossier(c).debt; const usd = debt.filter((x) => x.currency === 'USD').reduce((s, x) => s + x.amount, 0) / debt.reduce((s, x) => s + x.amount, 0); return mc(rng, `${c.symbol}: افتح جدول الديون. نسبة الدين بالدولار من إجمالي الدين تقريبًا؟`, fmt(usd * 100, 0) + '٪', [fmt(clamp(usd + 0.25, 0, 1) * 100, 0) + '٪', fmt(clamp(usd - 0.2, 0, 1) * 100, 0) + '٪', fmt(clamp(1 - usd, 0, 1) * 100 + (usd === 0.5 ? 10 : 0), 0) + '٪'], 'جمع القروض بالدولار ÷ إجمالي القروض.'); });
    gen.push(() => mc(rng, 'مكرر ربحية ٤ وديون متأخرة السداد ورأي مراقب حسابات متحفظ. التقييم الأدق؟', 'رخيص لسبب — مخاطر استمرارية', ['فرصة أكيدة', 'سهم دفاعي', 'أفضل من البنوك'], 'المكرر المنخفض ممكن يعكس مخاطر.'));
    gen.push(() => { const c = rng.pick(nonBank.filter((x) => dossier(x).statements.at(-1).eps > 0)); const y = dossier(c).statements.at(-1); const pe = rng.pick([8, 10, 12]); const v = pe * y.eps; return mc(rng, `${c.symbol}: لو مكرر القطاع العادل ${pe}× وربحية السهم ${fmt(y.eps, 3)}، القيمة العادلة؟`, fmt(v, 2), numOpts(rng, v, 2), 'القيمة = المكرر × EPS.'); });
  }
  if (level === 5) {
    for (const s of STATIC_Q[5]) gen.push(() => mc(rng, s[0], s[1][s[2]], s[1].filter((_, i) => i !== s[2]), s[3]));
    gen.push(() => mc(rng, 'في قضية تلاعب، أي دليل أقوى لربط حسابين بنفس المستفيد؟', 'نفس الـIP/الجهاز ونفس العنوان وتحويلات بينهم', ['إنهم اشتروا نفس السهم', 'إن أسماءهم شبه بعض', 'إنهم كسبوا'], 'الارتباط بيتثبت بالبيانات مش بالتشابه.'));
    gen.push(() => mc(rng, 'أفضل مؤشر لاكتشاف تداول من الداخل في الملف؟', 'توقيت الشراء قبل الإفصاح + صلة قرابة/عمل بالشركة', ['حجم الشراء الكبير لوحده', 'إن السهم طلع', 'إن الحساب جديد بس'], 'التوقيت والصلة هما قلب القضية.'));
    gen.push(() => mc(rng, 'مدير صندوق بيشتري سهم لصندوقه بعد ما اشتراه لحسابه الشخصي بدقايق. ده…', 'Front-running / تضارب مصالح', ['إدارة نشطة', 'تحوط', 'مسموح لو الكمية صغيرة'], 'مصلحة العميل أولًا.'));
  }
  // draw n distinct generators
  const idx = gen.map((_, i) => i);
  for (let i = idx.length - 1; i > 0; i--) { const j = rng.int(0, i); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  for (const i of idx.slice(0, E.n)) { try { qs.push(gen[i]()); } catch { /* a question whose data doesn't exist in this market is skipped */ } }
  return { level, seed, questions: qs, pass: passMark(career, level), fee: EXAMS[level].fee };
}
export function passMark(career, level) { const d = DIFFICULTY[career.difficulty || 'normal']; return Math.min(0.95, EXAMS[level].pass + d.examBump); }

/** Grade answers (array of chosen indices). Records the result and returns it. */
export function gradeExam(career, exam, answers) {
  const right = exam.questions.filter((q, i) => answers[i] === q.ok).length;
  const score = exam.questions.length ? right / exam.questions.length : 0;
  const passed = score >= exam.pass;
  career.exams = career.exams || {};
  const prev = career.exams[exam.level];
  career.exams[exam.level] = { passed: passed || !!prev?.passed, best: Math.max(score, prev?.best || 0), tries: (prev?.tries || 0) + 1, date: career.date, day: career.dayIndex };
  if (passed && !prev?.passed) career.xp += EXAMS[exam.level].xp;
  return { right, total: exam.questions.length, score, passed, first: passed && !prev?.passed };
}
/** One attempt per level per session. */
export function canTakeExam(career, level) {
  if (level > 1 && !career.exams?.[level - 1]?.passed) return { ok: false, reason: 'PREV' };
  const e = career.exams?.[level];
  if (e?.passed) return { ok: false, reason: 'DONE' };
  if (e && e.day === career.dayIndex) return { ok: false, reason: 'TODAY' };
  if (career.wallet < EXAMS[level].fee) return { ok: false, reason: 'FEE' };
  return { ok: true };
}

// ------------------------------------------------------------------ difficulty
export const DIFFICULTY = {
  easy: { ar: 'سهل', en: 'Easy', desc_ar: 'المراحل أقصر والأهداف أسهل. للتعلم.', len: 0.7, goal: 0.75, examBump: -0.1, examFinal: 0, broke: 0.25, wallet: 1.2 },
  normal: { ar: 'عادي', en: 'Normal', desc_ar: 'مسيرة كاملة: ساعات لعب، وامتحانات بتتطلب للنهايات الكبيرة.', len: 1, goal: 1, examBump: 0, examFinal: 1, broke: 0.3, wallet: 1 },
  hard: { ar: 'صعب', en: 'Hard', desc_ar: 'أهداف أعلى، امتحانات أصعب، وفلوس أقل. كل غلطة بتتحسب.', len: 1.3, goal: 1.35, examBump: 0.05, examFinal: 1, broke: 0.4, wallet: 0.8 },
  legend: { ar: 'أسطوري', en: 'Legend', desc_ar: 'نص الفلوس، أهداف مضاعفة، ونسبة نجاح ٩٠٪ في الامتحانات. للمحترفين.', len: 1.6, goal: 1.8, examBump: 0.1, examFinal: 1, broke: 0.5, wallet: 0.5 },
};

// ------------------------------------------------------------------ badges
const B = (id, icon, ar, en, desc_ar, tier, check) => ({ id, icon, ar, en, desc_ar, tier, check });
export const BADGES = [
  B('first_trade', '🎟️', 'أول صفقة', 'First trade', 'نفّذت أول صفقة في حياتك', 1, (k) => k.results.length >= 1),
  B('ten_sessions', '🗓️', 'عشر جلسات', 'Ten sessions', 'اتداولت في ١٠ جلسات', 1, (k) => k.results.length >= 10),
  B('fifty_sessions', '🏛️', 'ابن السوق', 'Market regular', 'اتداولت في ٥٠ جلسة', 3, (k) => k.results.length >= 50),
  B('reader', '📚', 'قارئ القوائم', 'Statement reader', 'فتحت ملفات ٢٠ شركة مختلفة', 1, (k) => Object.keys(k.readEver || {}).length >= 20),
  B('analyst_all', '🔬', 'عين على كل السوق', 'Saw the whole market', 'فتحت ملفات ١٠٠ شركة مختلفة', 3, (k) => Object.keys(k.readEver || {}).length >= Math.min(100, k.market.companies.length)),
  B('green_streak', '🍀', 'تلات أيام خضرا', 'Three green days', '٣ جلسات متتالية بربح صافي', 2, (k) => k.results.slice(-3).length === 3 && k.results.slice(-3).every((r) => r.net > 0)),
  B('grade_s', '🌟', 'تقييم S', 'Grade S', 'خدت تقييم S في تقرير يوم', 2, (k) => k.results.some((r) => r.grade === 'S')),
  B('low_fees', '🧮', 'حاسب العمولة', 'Fee-aware', '١٠ جلسات ومصاريفك أقل من ٠٫٥٪ من ثروتك', 2, (k) => k.results.length >= 10 && k.results.reduce((s, r) => s + r.fees, 0) < k.startWealth * 0.005),
  B('plus10', '📈', '+١٠٪', '+10%', 'ثروتك زادت ١٠٪ عن البداية', 1, (k, w) => w >= k.startWealth * 1.1),
  B('plus50', '🚀', '+٥٠٪', '+50%', 'ثروتك زادت ٥٠٪ عن البداية', 3, (k, w) => w >= k.startWealth * 1.5),
  B('double', '💎', 'ضاعفت فلوسك', 'Doubled', 'ثروتك وصلت ضعف البداية', 4, (k, w) => w >= k.startWealth * 2),
  B('beat_index', '🏁', 'كسبت المؤشر', 'Beat the index', 'بعد ٢٠ جلسة عائدك أعلى من صندوق المؤشر', 3, (k, w) => { const ix = k.world?.indexHist || []; return ix.length > 20 && w / k.startWealth - 1 > ix.at(-1).NX30 / ix[0].NX30 - 1; }),
  B('exam1', '🎓', 'رخصة ١', 'License 1', 'نجحت في امتحان المستوى ١', 1, (k) => k.exams?.[1]?.passed),
  B('exam3', '📊', 'محلل فني', 'Technical analyst', 'نجحت في امتحان المستوى ٣', 2, (k) => k.exams?.[3]?.passed),
  B('exam5', '🏅', 'محلل معتمد', 'Chartered analyst', 'نجحت في كل الامتحانات الخمسة', 4, (k) => k.exams?.[5]?.passed),
  B('case1', '🕵️', 'أول قضية', 'First case', 'حليت أول قضية صح', 1, (k) => k.cases.solved >= 1),
  B('case10', '⚖️', 'عشر قضايا', 'Ten cases', 'حليت ١٠ قضايا صح', 3, (k) => k.cases.solved >= 10),
  B('clean_record', '🤍', 'سجل نضيف', 'Clean record', '٥ قضايا ومتهمتش بريء', 2, (k) => k.cases.solved >= 5 && !(k.story?.flags?.wrongful > 0)),
  B('followers1k', '📣', 'ألف متابع', '1k followers', '١٬٠٠٠ متابع على ساحة', 1, (k) => k.social?.followers >= 1000),
  B('followers10k', '🎙️', 'صوت مسموع', 'A voice', '١٠٬٠٠٠ متابع على ساحة', 3, (k) => k.social?.followers >= 10000),
  B('integrity', '🛡️', 'ضمير حي', 'Integrity', 'النزاهة وصلت ٨٥', 2, (k) => k.mind?.ethics >= 85),
  B('iron', '🧊', 'أعصاب حديد', 'Iron nerves', 'الأعصاب وصلت ٨٠', 2, (k) => k.mind?.nerve >= 80),
  B('scholar', '🧠', 'عالم', 'Scholar', 'العلم وصل ٨٠', 3, (k) => k.mind?.knowledge >= 80),
  B('refused_mm', '🚫', 'رفضت التلاعب', 'Said no', 'رفضت أو بلّغت عن عرض تلاعب من صانع سوق', 2, (k) => ['refuse', 'report'].includes(k.story?.flags?.mmOffer)),
  B('dividend', '🎁', 'صياد الكوبونات', 'Dividend hunter', 'قبضت كوبونات بأكتر من ١٬٠٠٠ ج', 2, (k) => (k.account?.dividends || 0) >= 1000),
  B('reader_paper', '📰', 'قارئ الجرنال', 'Newspaper reader', 'اشتريت الجرنال ١٠ مرات', 1, (k) => (k.papersBought || 0) >= 10),
  B('ended', '🏆', 'خلّصت المسيرة', 'Finished', 'وصلت لنهاية من نهايات الخاتمة', 3, (k) => !!k.story?.final && k.story.final !== 'end_broke'),
];
/** Check all badges; returns the newly earned ones (and records them). */
export function checkBadges(career, wealthNow) {
  career.badges = career.badges || {};
  const got = [];
  for (const b of BADGES) {
    if (career.badges[b.id]) continue;
    let ok = false;
    try { ok = !!b.check(career, wealthNow); } catch { ok = false; }
    if (ok) { career.badges[b.id] = career.date; career.xp += b.tier * 15; got.push(b); }
  }
  return got;
}
