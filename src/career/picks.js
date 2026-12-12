// Sector rotation and the daily recommendations desk (توصيات اليوم).
// Each session one sector is "hot" (fresh money and news) and one is "cold". That sector's stocks get a
// same-day news shock, so the agents actually bid them up (or sell them) during the session; the
// market's carry-over then fades it over the next sessions, so rotation never inflates prices for good.
// The desk publishes three ideas a day with entry, stop and target, and keeps a public track record,
// so the player sees different stocks work on different days — and that recommendations miss too.
// Everything here is fictional and educational; it is not investment advice.

import { RNG } from '../engine/rng.js';

const r3 = (x) => Math.round(x * 1000) / 1000;
export const SECTOR_NEWS = {
  banks: ['توقعات بتخفيض الفايدة في الاجتماع الجاي — البنوك في الصورة', 'نتايج بنوك أقوى من المتوقع'],
  financials: ['طروحات جديدة جاية وشركات السمسرة مستفيدة', 'قيم تداول عالية بترفع أرباح شركات الوساطة'],
  real_estate: ['مبيعات عقارية قياسية في المعارض', 'تسهيلات جديدة في سداد الأراضي للمطورين'],
  fertilizers: ['أسعار اليوريا العالمية بتطلع', 'عقود تصدير أسمدة جديدة لأوروبا'],
  tobacco: ['زيادة أسعار السجاير المحلية', 'توزيعات نقدية متوقعة'],
  telecom: ['زيادة أسعار باقات الإنترنت', 'ترخيص تقنيات جديدة'],
  basic_resources: ['أسعار المعادن عالميًا في صعود', 'طلب صيني قوي على الخامات'],
  building: ['المشروعات القومية بتسحب أسمنت وحديد', 'أسعار الأسمنت اتعدلت لفوق'],
  chemicals: ['هوامش البتروكيماويات بتتحسن', 'تصدير كيماويات لأسواق جديدة'],
  food: ['المستهلك بيرجع يصرف تاني', 'انخفاض أسعار القمح والزيت عالميًا'],
  transport: ['حركة قناة السويس بتتحسن', 'عقود نقل وشحن جديدة'],
  healthcare: ['تسعير جديد للأدوية', 'توسعات في التأمين الصحي الشامل'],
  industrials: ['عقود صناعية مع دول الخليج', 'حوافز تصدير جديدة'],
  textiles: ['أسعار القطن نازلة والمصانع مستفيدة', 'طلبيات تصدير ملابس كبيرة'],
  construction: ['مشروعات بنية تحتية جديدة اتطرحت', 'مستحقات المقاولين بتتصرف'],
  tech: ['التحول الرقمي الحكومي بيوسع', 'مدفوعات إلكترونية بأرقام قياسية'],
  insurance: ['نمو أقساط التأمين', 'قانون التأمين الموحد بيفتح سوق جديد'],
  education: ['موسم التقديم والأقساط الجديدة', 'جامعات خاصة جديدة'],
  tourism: ['أرقام سياحة قياسية', 'رحلات طيران جديدة لمصر'],
  energy: ['أسعار الغاز والبترول بتطلع', 'اكتشافات غاز جديدة'],
  retail: ['موسم تخفيضات قوي', 'توسع في فروع جديدة'],
};
const COLD_NEWS = ['جني أرباح بعد صعود قوي', 'أخبار عن زيادة التكاليف', 'مبيعات أجانب على القطاع', 'قلق من الديون'];

const sectorsOf = (career) => [...new Set(career.market.companies.map((c) => c.sector))];
export function sectorAr(career, sector) { return career.market.companies.find((c) => c.sector === sector)?.sector_ar || sector; }

/** Today's rotation (deterministic per career and session). */
export function rotationFor(career, day = career.dayIndex) {
  const rng = new RNG(`${career.seed}:rotation:${day}`);
  const secs = sectorsOf(career);
  const hot = rng.pick(secs);
  let cold = rng.pick(secs); if (cold === hot) cold = secs[(secs.indexOf(hot) + 1) % secs.length];
  return { day, hot, cold, hotK: rng.range(1.03, 1.06), coldK: rng.range(0.96, 0.98), why: rng.pick(SECTOR_NEWS[hot] || ['سيولة داخلة على القطاع']), coldWhy: rng.pick(COLD_NEWS) };
}
/** Apply today's rotation once per session as a same-day news shock on the sector's stocks: traders
 * re-price them during the session, and the market's own carry-over decays it in the next days. */
export function applyRotation(career) {
  const m = career.market;
  if (m.rotation?.day === career.dayIndex) return m.rotation;
  const rot = rotationFor(career);
  for (const c of m.companies) {
    const k = c.sector === rot.hot ? rot.hotK : c.sector === rot.cold ? rot.coldK : 1;
    if (k !== 1) c.carryShock = r3((c.carryShock || 1) * k);
  }
  m.rotation = rot;
  return rot;
}

// ------------------------------------------------------------------ the desk
const ANALYSTS = ['د. سلمى — بيت الخبرة', 'نور — تحليل فني', 'مكتب أبحاث النيل'];
function initDesk(career) { return (career.picks = career.picks || { day: -1, list: [], history: [] }); }

/** Score yesterday's and older open ideas against the closes, then publish today's three. */
export function deskMorning(career) {
  const d = initDesk(career);
  if (d.day === career.dayIndex) return d;
  const m = career.market, hist = m.history || {};
  for (const p of d.history) {
    if (p.status !== 'open') continue;
    const h = (hist[p.sym] || []).slice(p.histLen);
    for (const px of h) {
      if (px <= p.stop) { p.status = 'stop'; p.exit = px; break; }
      if (px >= p.target) { p.status = 'target'; p.exit = px; break; }
    }
    p.last = h.at(-1) ?? p.entry;
    if (p.status === 'open' && career.dayIndex - p.day >= 6) { p.status = 'expired'; p.exit = p.last; }
  }
  d.day = career.dayIndex;
  const rng = new RNG(`${career.seed}:desk:${career.dayIndex}`);
  const rot = m.rotation?.day === career.dayIndex ? m.rotation : rotationFor(career);
  // the desk reads the news right most of the time, not always
  const readsRight = rng.chance(0.7);
  const sector = readsRight ? rot.hot : rng.pick(sectorsOf(career));
  const used = new Set();
  const pickFrom = (xs) => { xs = xs.filter((c) => !used.has(c.symbol) && c.price > 0.5); if (!xs.length) return null; const c = rng.pick(xs.slice(0, 6)); used.add(c.symbol); return c; };
  const bySector = m.companies.filter((c) => c.sector === sector).sort((a, b) => b.fairValue / b.price - a.fairValue / a.price);
  const value = [...m.companies].sort((a, b) => b.fairValue / b.price - a.fairValue / a.price);
  const momentum = [...m.companies].filter((c) => (hist[c.symbol] || []).length > 5).sort((a, b) => { const r = (c) => { const h = hist[c.symbol]; return h.at(-1) / h.at(-6); }; return r(b) - r(a); });
  const ideas = [
    [pickFrom(bySector), 'sector', `قطاع ${sectorAr(career, sector)} عليه عين: ${readsRight ? rot.why : 'قراءتنا إن السيولة هتلف عليه'}`],
    [pickFrom(value), 'value', 'السعر أقل من القيمة العادلة في تقديرنا والميزانية كويسة'],
    [pickFrom(momentum.length ? momentum : value), 'momentum', 'زخم صاعد آخر ٥ جلسات وفوليوم بيزيد'],
  ];
  d.list = ideas.filter(([c]) => c).map(([c, kind, why], i) => {
    const stopPct = kind === 'momentum' ? 0.05 : 0.06, tgtPct = kind === 'sector' ? 0.05 : kind === 'value' ? 0.08 : 0.06;
    const p = { id: `${career.dayIndex}:${c.symbol}`, day: career.dayIndex, date: career.date, sym: c.symbol, name: c.name_ar, sector: c.sector_ar, kind, why, analyst: ANALYSTS[i % ANALYSTS.length], entry: c.price, stop: r3(c.price * (1 - stopPct)), target: r3(c.price * (1 + tgtPct)), histLen: (hist[c.symbol] || []).length, status: 'open' };
    return p;
  });
  d.history = [...d.history, ...d.list].slice(-60);
  return d;
}
export function trackRecord(career) {
  const d = initDesk(career);
  const closed = d.history.filter((p) => p.status !== 'open');
  const wins = closed.filter((p) => (p.exit ?? p.entry) > p.entry).length;
  const avg = closed.length ? closed.reduce((s, p) => s + ((p.exit ?? p.entry) / p.entry - 1), 0) / closed.length : 0;
  return { closed: closed.length, wins, rate: closed.length ? wins / closed.length : 0, avg, open: d.history.filter((p) => p.status === 'open').length };
}
