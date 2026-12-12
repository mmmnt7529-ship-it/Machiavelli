// The world outside the Nile Exchange: the Fed, US data, Wall Street, oil, gold, the dollar, Gulf and
// Asian markets, and crypto. It moves one step per session with shared factors (global risk appetite
// and the dollar) so prices are correlated the way real markets roughly are, and it feeds the local
// market: a Fed surprise or a global sell-off pushes foreigners out of Cairo, oil moves the fertilizer
// and petrochemical names, gold in EGP follows the ounce and the pound.
// All levels are illustrative and fictional in timing — verify_against_current_market_data.

import { RNG } from '../engine/rng.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const rnd = (x, d = 2) => Math.round(x * 10 ** d) / 10 ** d;

export const GLOBAL_LABELS = {
  spx: { ar: 'إس آند بي ٥٠٠', en: 'S&P 500', d: 0 }, ndx: { ar: 'ناسداك ١٠٠', en: 'Nasdaq 100', d: 0 }, dow: { ar: 'داو جونز', en: 'Dow Jones', d: 0 },
  brent: { ar: 'خام برنت ($/برميل)', en: 'Brent ($/bbl)', d: 2 }, xau: { ar: 'الذهب ($/أونصة)', en: 'Gold ($/oz)', d: 1 },
  btc: { ar: 'بيتكوين ($)', en: 'Bitcoin ($)', d: 0 }, eth: { ar: 'إيثريوم ($)', en: 'Ether ($)', d: 0 },
  eurusd: { ar: 'يورو/دولار', en: 'EUR/USD', d: 4 }, gbpusd: { ar: 'إسترليني/دولار', en: 'GBP/USD', d: 4 }, usdjpy: { ar: 'دولار/ين', en: 'USD/JPY', d: 2 },
  dxy: { ar: 'مؤشر الدولار', en: 'Dollar index', d: 2 }, tasi: { ar: 'السوق السعودي (تاسي)', en: 'Saudi TASI', d: 0 }, adx: { ar: 'سوق أبوظبي', en: 'Abu Dhabi', d: 0 },
  nikkei: { ar: 'نيكاي اليابان', en: 'Nikkei 225', d: 0 }, hsi: { ar: 'هانج سنج هونج كونج', en: 'Hang Seng', d: 0 }, dax: { ar: 'داكس ألمانيا', en: 'DAX', d: 0 },
  us10y: { ar: 'عائد السندات الأمريكية ١٠ سنين', en: 'US 10y yield', d: 3, pct: true },
};

export function initGlobal(career) {
  const w = career.world;
  if (w.global) return w.global;
  w.global = {
    px: { spx: 6620, ndx: 23850, dow: 46400, brent: 68.4, xau: 3600, btc: 95200, eth: 3310, eurusd: 1.162, gbpusd: 1.334, usdjpy: 150.6, dxy: 99.1, tasi: 11480, adx: 10120, nikkei: 48900, hsi: 25600, dax: 24100, us10y: 0.0412 },
    prev: null, hl: {},
    fed: 0.0375, fedNext: 9, fedLast: null, usCPI: 0.028, usCPIprev: 0.028, cpiNext: 6, nfpNext: 3, nfp: 140, unemp: 0.043,
    chinaPMI: 50.2, opecNext: 14, risk: 0, dollar: 0, headlines: [], history: [],
  };
  w.global.prev = { ...w.global.px };
  return w.global;
}

/** One session of world news and prices. Returns today's headlines (also stored on the world). */
export function advanceGlobal(career) {
  const w = career.world, g = initGlobal(career), m = w.macro;
  const rng = new RNG(`${career.seed}:global:${career.dayIndex}`);
  const H = [];
  const head = (region, ar, en, tone = 0, extra = {}) => H.push({ region, ar, en, tone, ...extra });
  g.prev = { ...g.px };
  // shared factors: risk appetite (persistent) and the dollar
  g.risk = clamp(g.risk * 0.8 + rng.normal(0, 1), -4, 4);
  g.dollar = clamp(g.dollar * 0.85 + rng.normal(0, 1), -4, 4);
  let riskShock = 0, oilShock = 0, cryptoShock = 0, fedShock = 0;
  // ---- scheduled US data
  g.cpiNext--; g.nfpNext--; g.fedNext--; g.opecNext--;
  if (g.cpiNext <= 0) {
    g.cpiNext = 20; g.usCPIprev = g.usCPI;
    g.usCPI = rnd(clamp(g.usCPI + rng.normal(-0.0004, 0.0025), 0.012, 0.06), 4);
    const surprise = g.usCPI - g.usCPIprev;
    riskShock -= surprise * 400; fedShock += surprise * 300;
    head('us', `التضخم الأمريكي ${surprise > 0 ? 'أعلى' : 'أقل'} من الشهر اللي فات: ${(g.usCPI * 100).toFixed(1)}٪ — ${surprise > 0 ? 'الأسواق خايفة الفيدرالي يتأخر في التخفيض' : 'الأسواق بتراهن على تخفيض الفايدة'}`, `US CPI ${(g.usCPI * 100).toFixed(1)}%`, surprise > 0 ? -1 : 1, { big: Math.abs(surprise) > 0.002 });
  }
  if (g.nfpNext <= 0) {
    g.nfpNext = 20;
    g.nfp = Math.round(rng.normal(130, 80));
    g.unemp = rnd(clamp(g.unemp + rng.normal(0, 0.0015), 0.034, 0.07), 4);
    riskShock += (g.nfp - 130) / 120;
    head('us', `الوظايف الأمريكية: ${g.nfp >= 0 ? '+' : ''}${g.nfp} ألف وظيفة، والبطالة ${(g.unemp * 100).toFixed(1)}٪ — ${g.nfp > 200 ? 'اقتصاد سخن والدولار بيقوى' : g.nfp < 50 ? 'تباطؤ واضح وكلام عن ركود' : 'أرقام في المتوقع'}`, `Payrolls ${g.nfp}k, unemployment ${(g.unemp * 100).toFixed(1)}%`, g.nfp < 50 ? -1 : 0);
  }
  if (g.fedNext <= 0) {
    g.fedNext = 16;
    let dec = 'hold';
    if (g.usCPI < 0.024 && g.unemp > 0.044) dec = 'cut';
    else if (g.usCPI > 0.038) dec = 'hike';
    else if (g.usCPI < 0.03 && rng.chance(0.45)) dec = 'cut';
    else if (g.usCPI > 0.033 && rng.chance(0.3)) dec = 'hike';
    const bp = dec === 'cut' ? -0.0025 : dec === 'hike' ? 0.0025 : 0;
    const expected = rng.chance(0.75);
    g.fed = rnd(clamp(g.fed + bp, 0.0025, 0.08), 4);
    g.fedLast = { dec, bp, day: career.dayIndex, expected };
    if (!expected) { riskShock += dec === 'cut' ? 1.8 : dec === 'hike' ? -2.5 : -0.8; fedShock += dec === 'hike' ? 1 : dec === 'cut' ? -1 : 0.4; }
    head('us', `الفيدرالي الأمريكي ${dec === 'cut' ? 'خفّض' : dec === 'hike' ? 'رفع' : 'ثبّت'} الفايدة ${bp ? '٠٫٢٥٪ ' : ''}لـ ${(g.fed * 100).toFixed(2)}٪${expected ? ' زي ما كان متوقع' : ' — مفاجأة للأسواق!'}`, `Fed ${dec} to ${(g.fed * 100).toFixed(2)}%${expected ? '' : ' — a surprise'}`, dec === 'hike' ? -1 : dec === 'cut' ? 1 : 0, { big: true, fed: dec, surprise: !expected });
  }
  if (g.opecNext <= 0) {
    g.opecNext = 22;
    const d = rng.pick(['cut', 'hold', 'hold', 'raise']);
    oilShock += d === 'cut' ? 0.05 : d === 'raise' ? -0.04 : 0;
    head('world', `أوبك+ ${d === 'cut' ? 'قررت تخفيض الإنتاج — البترول قفز' : d === 'raise' ? 'هتزود الإنتاج — البترول نزل' : 'ثبّتت الإنتاج'}`, `OPEC+ ${d}`, d === 'cut' ? 1 : 0, { big: d !== 'hold' });
  }
  // ---- random world events
  if (rng.chance(0.06)) { oilShock += rng.range(0.04, 0.09); riskShock -= 1.2; head('world', rng.pick(['توتر في مضيق مهم للملاحة — شركات الشحن بتغير مساراتها والبترول بيطير', 'هجوم على منشأة بترول في المنطقة — برنت قفز في دقايق', 'عاصفة في خليج المكسيك وقفت منصات بترول']), 'Supply shock lifts oil', -1, { big: true }); }
  if (rng.chance(0.05)) { riskShock -= rng.range(1.5, 3); head('us', rng.pick(['بنك أمريكي متوسط وقع في مشكلة سيولة — الأسواق بتسأل: مين التاني؟', 'نتايج شركة تكنولوجيا عملاقة خيبت الآمال — ناسداك تحت ضغط', 'خلاف في الكونجرس على سقف الدين — قلق من توقف الحكومة']), 'US risk-off', -1, { big: true }); }
  if (rng.chance(0.05)) { riskShock += rng.range(1, 2.2); head('us', rng.pick(['نتايج شركات الرقايق فوق التوقعات بكتير — ناسداك في قمة جديدة', 'اتفاق تجاري كبير بين أمريكا والصين — الأسهم بتطير', 'بيانات قوية للمستهلك الأمريكي — وول ستريت فرحانة']), 'US risk-on', 1); }
  if (rng.chance(0.05)) { cryptoShock += rng.pick([-1, 1]) * rng.range(0.08, 0.18); head('crypto', cryptoShock > 0 ? rng.pick(['صندوق استثمار ضخم أعلن إنه هيحط جزء من أصوله في بيتكوين', 'دولة جديدة سمحت بتداول العملات المشفرة رسميًا']) : rng.pick(['منصة تداول عملات مشفرة كبيرة وقفت السحب — ذعر في السوق', 'اختراق لمنصة كريبتو وسرقة ملايين الدولارات', 'جهة رقابية كبيرة رفعت قضية على منصة عملات مشفرة']), cryptoShock > 0 ? 'Crypto rally' : 'Crypto crash', cryptoShock > 0 ? 1 : -1, { big: true }); }
  if (rng.chance(0.08)) { const v = rnd(rng.normal(50, 1), 1); g.chinaPMI = v; riskShock += (v - 50) * 0.4; oilShock += (v - 50) * 0.01; head('asia', `مؤشر مديري المشتريات في الصين ${v} — ${v >= 50 ? 'المصانع بتتوسع' : 'المصانع بتنكمش'}`, `China PMI ${v}`, v >= 50 ? 1 : -1); }
  if (rng.chance(0.07)) head('gulf', rng.pick(['صندوق سيادي خليجي بيدرس استثمارات جديدة في مصر', 'السوق السعودي بيستعد لطرح عام أولي كبير', 'بنوك الإمارات بتسجل أرباح قياسية', 'الكويت بترفع إنفاقها على البنية التحتية']), 'Gulf news', 1);
  // ---- prices
  const z = g.risk * 0.35 + riskShock, dz = g.dollar * 0.12 + fedShock * 0.8;
  const step = (k, ret) => { g.px[k] = g.px[k] * Math.exp(ret); };
  step('spx', 0.0003 + z * 0.0085 + rng.normal(0, 0.004));
  step('ndx', 0.0004 + z * 0.011 + rng.normal(0, 0.006));
  step('dow', 0.0002 + z * 0.0075 + rng.normal(0, 0.004));
  step('dax', 0.0002 + z * 0.008 + rng.normal(0, 0.005));
  step('nikkei', 0.0003 + z * 0.009 + dz * 0.003 + rng.normal(0, 0.006));
  step('hsi', z * 0.009 + (g.chinaPMI - 50) * 0.002 + rng.normal(0, 0.008));
  step('brent', oilShock + z * 0.006 - 0.03 * Math.log(g.px.brent / 70) + rng.normal(0, 0.016));
  step('tasi', z * 0.004 + (g.px.brent / g.prev.brent - 1) * 0.25 + rng.normal(0, 0.006));
  step('adx', z * 0.004 + rng.normal(0, 0.005));
  step('xau', 0.0007 - dz * 0.004 - z * 0.002 + rng.normal(0, 0.008));
  step('btc', cryptoShock + z * 0.008 - 0.002 * Math.log(g.px.btc / (95000 * (1 + 0.0009 * career.dayIndex))) + rng.normal(0.0008, 0.024) * (rng.chance(0.04) ? 2.5 : 1));
  step('eth', Math.log(g.px.btc / g.prev.btc) * 1.1 + rng.normal(0, 0.014));
  step('dxy', dz * 0.003 - 0.02 * Math.log(g.px.dxy / 99) + rng.normal(0, 0.002));
  step('eurusd', -dz * 0.0028 - 0.02 * Math.log(g.px.eurusd / 1.16) + rng.normal(0, 0.0025));
  step('gbpusd', -dz * 0.0025 + rng.normal(0, 0.0032));
  step('usdjpy', dz * 0.003 + z * 0.002 - 0.02 * Math.log(g.px.usdjpy / 150) + rng.normal(0, 0.0035));
  g.px.us10y = clamp(g.px.us10y + fedShock * 0.0006 + z * 0.0003 + rng.normal(0, 0.0004), 0.01, 0.08);
  for (const [k, v] of Object.entries(g.px)) g.px[k] = rnd(v, GLOBAL_LABELS[k].d + (k === 'us10y' ? 2 : 0));
  // intraday ranges (for leveraged positions: was a stop or a liquidation touched during the day?)
  for (const k of Object.keys(g.px)) {
    const o = g.prev[k], c = g.px[k], span = Math.abs(c / o - 1) + Math.abs(rng.normal(0, 0.006)) * (k === 'btc' || k === 'eth' ? 3 : 1);
    g.hl[k] = { o, c, h: Math.max(o, c) * (1 + span * rng.range(0.2, 0.7)), l: Math.min(o, c) * (1 - span * rng.range(0.2, 0.7)) };
  }
  // ---- the daily wrap (always there, so the paper's world page is never empty)
  const iso = (x) => `\u2066${x}\u2069`;
  const pc = (k) => { const v = (g.px[k] / g.prev[k] - 1) * 100; return iso(`${v >= 0 ? '+' : ''}${v.toFixed(1)}%`); };
  const sR = g.px.spx / g.prev.spx - 1;
  head('us', `وول ستريت ${sR > 0.004 ? 'قفلت على ارتفاع' : sR < -0.004 ? 'قفلت على تراجع' : 'قفلت مستقرة'}: ${iso('S&P 500')} ${pc('spx')}، ناسداك ${pc('ndx')}، داو جونز ${pc('dow')}`, `Wall St: S&P ${pc('spx')}`, Math.sign(Math.round(sR * 250)), { wrap: true });
  head('world', `برنت ${iso(g.px.brent.toFixed(1) + '$')} (${pc('brent')}) — الأوقية ${iso(Math.round(g.px.xau) + '$')} (${pc('xau')}) — مؤشر الدولار ${iso(g.px.dxy.toFixed(1))}`, `Brent ${g.px.brent.toFixed(1)}, gold ${Math.round(g.px.xau)}`, 0, { wrap: true });
  head('asia', `آسيا وأوروبا: نيكاي ${pc('nikkei')}، هانج سينج ${pc('hsi')}، داكس ${pc('dax')}`, `Asia/Europe wrap`, 0, { wrap: true });
  head('crypto', `بيتكوين ${iso(Math.round(g.px.btc).toLocaleString('en-US') + '$')} (${pc('btc')})، إيثريوم ${iso(Math.round(g.px.eth).toLocaleString('en-US') + '$')} (${pc('eth')})`, `BTC ${Math.round(g.px.btc)}`, 0, { wrap: true });
  head('gulf', `الخليج: تاسي ${pc('tasi')}، أبوظبي ${pc('adx')}`, 'Gulf wrap', 0, { wrap: true });
  // ---- feed the local market
  if (m) {
    const gold21 = g.px.xau / 31.1035 * 0.875 * m.usd * (1 + (m.goldPremium ?? 0.01));
    m.gold = Math.round(gold21);
  }
  const bigDown = (g.px.spx / g.prev.spx - 1) < -0.022 || (g.fedLast?.day === career.dayIndex && g.fedLast.dec === 'hike' && !g.fedLast.expected);
  const bigUp = (g.px.spx / g.prev.spx - 1) > 0.02 || (g.fedLast?.day === career.dayIndex && g.fedLast.dec === 'cut' && !g.fedLast.expected);
  if (bigDown && rng.chance(0.55)) { w.forced[career.dayIndex + 1] = w.forced[career.dayIndex + 1] || 'black_day'; head('egypt', 'توقعات بضغوط بيعية من الأجانب على البورصة المصرية بكرة بعد هبوط الأسواق العالمية', 'Foreign selling expected in Cairo tomorrow', -1); }
  if (bigUp && rng.chance(0.45)) { w.forced[career.dayIndex + 1] = w.forced[career.dayIndex + 1] || 'euphoria'; head('egypt', 'شهية مخاطرة عالمية — صناديق الأسواق الناشئة بتشتري', 'EM funds buying', 1); }
  const oilR = g.px.brent / g.prev.brent - 1;
  if (Math.abs(oilR) > 0.025) {
    for (const c of career.market.companies) {
      const beta = { fertilizers: 0.25, chemicals: 0.3, energy: 0.35, transport: -0.15 }[c.sector];
      if (beta) c.fairValue = Math.round(c.fairValue * (1 + oilR * beta) * 1000) / 1000;
    }
  }
  g.headlines = H;
  g.history.push({ day: career.dayIndex, spx: g.px.spx, brent: g.px.brent, xau: g.px.xau, btc: g.px.btc, eurusd: g.px.eurusd });
  if (g.history.length > 260) g.history.shift();
  return H;
}

export const chg = (g, k) => (g.prev?.[k] ? g.px[k] / g.prev[k] - 1 : 0);
