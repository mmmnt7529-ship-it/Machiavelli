/**
 * MockProvider: deterministic, realistic-looking data for every listed symbol
 * so the whole UI works before a vendor contract is signed.
 *
 * - Same (symbol, date) always yields the same bars, so the worker, the web
 *   process and every visitor agree without shared storage.
 * - Bars follow the real market calendar (sessions, weekends, holidays).
 * - A 15-minute licensed delay is simulated: a bar only becomes visible
 *   `delayMinutes` after it closes.
 * - Index levels are derived from their members (cap-weighted for EGX30 and
 *   main Gulf indices, equal-weighted for EGX70/EGX100 EWI).
 *
 * Everything this provider returns is labelled source "mock" and the UI shows
 * a visible "demo data" banner. None of it is market data.
 */
import { getCalendar, getMarket } from "../markets/calendar";
import { continuousWindows } from "../markets/status";
import { addDays, localDate } from "../markets/time";
import type { Market, MarketCode } from "../markets/types";
import type {
  Bar, CorporateAction, Disclosure, Fundamentals, MarketDataProvider, NewsItem, Quote, StatementLine,
} from "./types";
import { ALL_SECURITIES, INDICES, type IndexDef, type Security, type SectorKey } from "./universe";

// ---------- deterministic randomness ----------
function hash(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gauss(r: () => number): number {
  const u = Math.max(r(), 1e-12);
  const v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const HISTORY_START = "2021-12-01";
const ANCHOR = "2026-11-30";
const BAR_SEC = 15 * 60;

const SECTOR_VOL: Partial<Record<SectorKey, number>> = {
  banks: 0.8, real_estate: 1.25, technology: 1.3, basic_resources: 1.2, financial_services: 1.3,
  utilities: 0.6, telecom: 0.8, food: 0.9, healthcare: 0.9,
};
const SECTOR_PE: Record<SectorKey, number> = {
  banks: 5.5, financial_services: 11, real_estate: 8, basic_resources: 7, industrial: 10, telecom: 9,
  food: 14, healthcare: 16, energy: 12, construction: 7, consumer: 12, travel: 13, chemicals: 6.5,
  utilities: 18, insurance: 9, technology: 22,
};

interface DaySeries {
  days: string[];
  /** Adjusted daily close by index of `days`. */
  close: number[];
  open: number[];
  ret: number[];
  turnover: number[];
}

function marketVol(m: Market) {
  return m.code === "EGX" ? 0.012 : 0.008;
}

const cache = new Map<string, DaySeries>();
const dayCache = new Map<string, string[]>();

function tradingDays(market: Market, upTo: string): string[] {
  const key = `${market.code}:${upTo}:${getCalendar().holidays.length}`;
  const hit = dayCache.get(key);
  if (hit) return hit;
  const { sessions, holidays } = getCalendar();
  const out: string[] = [];
  for (let d = HISTORY_START; d <= upTo; d = addDays(d, 1)) {
    if (continuousWindows(market, d, sessions, holidays).length) out.push(d);
  }
  dayCache.set(key, out);
  return out;
}

function series(sec: Security, upTo: string): DaySeries {
  const key = `${sec.market}:${sec.symbol}:${upTo}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const market = getMarket(sec.market)!;
  // Use a fixed horizon so the anchor normalisation never changes.
  const horizon = upTo > ANCHOR ? upTo : ANCHOR;
  const days = tradingDays(market, horizon);
  const beta = 0.6 + (hash(sec.symbol + "beta") % 1000) / 1000; // 0.6–1.6
  const idioVol = 0.011 * (SECTOR_VOL[sec.sector] ?? 1) * (sec.market === "EGX" ? 1.25 : 0.85);
  const drift = sec.market === "EGX" ? 0.0007 : 0.0002;
  const limit = market.dailyLimit * 0.9;
  const logC: number[] = [];
  const ret: number[] = [];
  const turnover: number[] = [];
  let acc = 0;
  for (const d of days) {
    const mf = gauss(rng(hash(`${sec.market}|${d}`))) * marketVol(market);
    const r1 = rng(hash(`${sec.market}|${sec.symbol}|${d}`));
    let r = drift + beta * mf + gauss(r1) * idioVol;
    // Occasional news-driven move.
    if (r1() < 0.015) r += (r1() < 0.5 ? -1 : 1) * idioVol * 3;
    r = Math.max(-limit, Math.min(limit, r));
    acc += r;
    logC.push(acc);
    ret.push(r);
    turnover.push(0.0012 * Math.exp(0.45 * gauss(r1) + 25 * Math.abs(r)));
  }
  const anchorIdx = Math.max(0, days.findIndex((d) => d >= ANCHOR));
  const shift = Math.log(sec.basePrice) - (logC[anchorIdx] ?? 0);
  const close = logC.map((x) => Math.exp(x + shift));
  const open = close.map((c, i) => {
    const prev = i === 0 ? c : close[i - 1]!;
    const g = gauss(rng(hash(`${sec.symbol}|gap|${days[i]}`)));
    return prev * Math.exp(ret[i]! * 0.2 + g * 0.002);
  });
  const end = days.findIndex((d) => d > upTo);
  const cut = end === -1 ? days.length : end;
  const s: DaySeries = {
    days: days.slice(0, cut), close: close.slice(0, cut), open: open.slice(0, cut),
    ret: ret.slice(0, cut), turnover: turnover.slice(0, cut),
  };
  cache.set(key, s);
  if (cache.size > 2000) cache.clear();
  return s;
}

function tick(price: number, unit: string): number {
  // Round to sensible tick sizes.
  if (unit === "fils") return Math.round(price * 10) / 10;
  if (price < 1) return Math.round(price * 1000) / 1000;
  if (price < 10) return Math.round(price * 1000) / 1000;
  return Math.round(price * 100) / 100;
}

const slotCache = new Map<string, number[]>();
function daySlots(market: Market, d: string): number[] {
  const key = `${market.code}:${d}:${getCalendar().holidays.length}`;
  const hit = slotCache.get(key);
  if (hit) return hit;
  const { sessions, holidays } = getCalendar();
  const slots: number[] = [];
  for (const w of continuousWindows(market, d, sessions, holidays)) {
    for (let t = w.start.getTime() / 1000; t + BAR_SEC <= w.end.getTime() / 1000 + 1; t += BAR_SEC) slots.push(t);
  }
  slotCache.set(key, slots);
  return slots;
}

/** All 15-minute bars of one trading day (full day, ignoring visibility). */
function intradayForDay(sec: Security, s: DaySeries, idx: number): Bar[] {
  const market = getMarket(sec.market)!;
  const d = s.days[idx]!;
  const slots = daySlots(market, d);
  if (!slots.length) return [];
  const r = rng(hash(`${sec.symbol}|intra|${d}`));
  const n = slots.length;
  const o = Math.log(s.open[idx]!);
  const c = Math.log(s.close[idx]!);
  const vol = Math.abs(s.ret[idx]!) * 0.5 + 0.004;
  const steps = Array.from({ length: n }, () => gauss(r) * vol / Math.sqrt(n));
  const sum = steps.reduce((a, b) => a + b, 0);
  const adj = (c - o - sum) / n;
  const unitMult = market.priceUnit === "fils" ? 1 / 1000 : 1;
  const dayVol = sec.shares * 1e6 * s.turnover[idx]!;
  const weights = slots.map((_, i) => {
    const x = i / Math.max(1, n - 1);
    return (0.8 + 1.4 * (x - 0.5) ** 2 * 4) * (0.6 + r() * 0.8);
  });
  const wsum = weights.reduce((a, b) => a + b, 0);
  let lp = o;
  return slots.map((time, i) => {
    const next = lp + steps[i]! + adj;
    const op = Math.exp(lp);
    const cl = Math.exp(next);
    const hi = Math.max(op, cl) * Math.exp(Math.abs(gauss(r)) * vol * 0.25);
    const lo = Math.min(op, cl) * Math.exp(-Math.abs(gauss(r)) * vol * 0.25);
    lp = next;
    const volume = Math.max(100, Math.round((dayVol * weights[i]!) / wsum / 10) * 10);
    const bar = {
      time,
      open: tick(op, market.priceUnit),
      high: tick(hi, market.priceUnit),
      low: tick(lo, market.priceUnit),
      close: tick(cl, market.priceUnit),
      volume,
      value: 0,
    };
    bar.high = Math.max(bar.high, bar.open, bar.close);
    bar.low = Math.min(bar.low, bar.open, bar.close);
    bar.value = Math.round(volume * ((bar.open + bar.high + bar.low + bar.close) / 4) * unitMult);
    return bar;
  });
}

function aggregate(bars: Bar[], time: number): Bar {
  return {
    time,
    open: bars[0]!.open,
    high: Math.max(...bars.map((b) => b.high)),
    low: Math.min(...bars.map((b) => b.low)),
    close: bars[bars.length - 1]!.close,
    volume: bars.reduce((a, b) => a + b.volume, 0),
    value: bars.reduce((a, b) => a + b.value, 0),
  };
}

function visibleCutoff(market: Market, now: Date): number {
  return now.getTime() / 1000 - market.delayMinutes * 60;
}

function dayStartUtc(market: Market, d: string): number {
  return daySlots(market, d)[0] ?? 0;
}

// ---------- index construction ----------
function members(idx: IndexDef): Security[] {
  return ALL_SECURITIES.filter((s) => s.market === idx.market && idx.members(s));
}
const EQUAL_WEIGHT = new Set(["EGX70", "EGX100"]);

function combine(idx: IndexDef, perMember: Bar[][], anchorPrices: number[]): Bar[] {
  // perMember[j] is aligned by time across members of the same market.
  const len = Math.min(...perMember.map((b) => b.length));
  const ms = members(idx);
  const ew = EQUAL_WEIGHT.has(idx.code);
  const weights = ms.map((m, j) => (ew ? 1 / ms.length : 0) || (m.shares * anchorPrices[j]!));
  const wsum = weights.reduce((a, b) => a + b, 0);
  const lvl = (j: number, p: number) => (p / anchorPrices[j]!) * (weights[j]! / wsum);
  const out: Bar[] = [];
  for (let i = 0; i < len; i++) {
    let o = 0, h = 0, l = 0, c = 0, v = 0, val = 0;
    perMember.forEach((bars, j) => {
      const b = bars[i]!;
      o += lvl(j, b.open); h += lvl(j, b.high); l += lvl(j, b.low); c += lvl(j, b.close);
      v += b.volume; val += b.value;
    });
    const k = idx.base;
    out.push({
      time: perMember[0]![i]!.time,
      open: round2(o * k), high: round2(Math.max(h, o, c) * k), low: round2(Math.min(l, o, c) * k),
      close: round2(c * k), volume: v, value: val,
    });
  }
  return out;
}
const round2 = (x: number) => Math.round(x * 100) / 100;

// ---------- provider ----------
export class MockProvider implements MarketDataProvider {
  readonly id = "mock";
  readonly licensedDelayMinutes = 15;

  private sec(market: MarketCode, symbol: string): Security | undefined {
    return ALL_SECURITIES.find((s) => s.market === market && s.symbol === symbol);
  }
  private index(market: MarketCode, symbol: string): IndexDef | undefined {
    return INDICES.find((i) => i.market === market && i.code === symbol);
  }

  /** Daily bars for a security, adjusted for corporate actions. */
  private dailyCache = new Map<string, Bar[]>();

  private dailySec(sec: Security, now: Date): Bar[] {
    const market = getMarket(sec.market)!;
    const today = localDate(now, market.timezone);
    const cutoff = visibleCutoff(market, now);
    const ck = `${sec.market}:${sec.symbol}:${today}:${Math.floor(cutoff / BAR_SEC)}:${getCalendar().holidays.length}`;
    const hit = this.dailyCache.get(ck);
    if (hit) return hit;
    if (this.dailyCache.size > 1000) this.dailyCache.clear();
    const s = series(sec, today);
    const out: Bar[] = [];
    for (let i = 0; i < s.days.length; i++) {
      const d = s.days[i]!;
      const intra = intradayForDay(sec, s, i);
      const vis = d === today ? intra.filter((b) => b.time + BAR_SEC <= cutoff) : intra;
      if (!vis.length) continue;
      out.push(aggregate(vis, dayStartUtc(market, d)));
    }
    this.dailyCache.set(ck, out);
    return out;
  }

  private intradaySec(sec: Security, from: Date, to: Date, now: Date): Bar[] {
    const market = getMarket(sec.market)!;
    const today = localDate(now, market.timezone);
    const s = series(sec, today);
    const cutoff = Math.min(visibleCutoff(market, now), to.getTime() / 1000);
    const fromLocal = localDate(from, market.timezone);
    const out: Bar[] = [];
    for (let i = 0; i < s.days.length; i++) {
      if (s.days[i]! < fromLocal) continue;
      for (const b of intradayForDay(sec, s, i)) {
        if (b.time >= from.getTime() / 1000 && b.time + BAR_SEC <= cutoff) out.push(b);
      }
    }
    return out;
  }

  private anchorPrices(ms: Security[]): number[] {
    return ms.map((m) => m.basePrice);
  }

  async getDailyBars(market: MarketCode, symbol: string, from: Date, to: Date, now = new Date()): Promise<Bar[]> {
    const fromS = from.getTime() / 1000;
    const toS = to.getTime() / 1000;
    const sec = this.sec(market, symbol);
    if (sec) return this.dailySec(sec, now).filter((b) => b.time >= fromS && b.time <= toS);
    const idx = this.index(market, symbol);
    if (!idx) return [];
    const ms = members(idx);
    const per = ms.map((m) => this.dailySec(m, now));
    return combine(idx, per, this.anchorPrices(ms)).filter((b) => b.time >= fromS && b.time <= toS);
  }

  async getIntradayBars(market: MarketCode, symbol: string, _i: "15m", from: Date, to: Date, now = new Date()): Promise<Bar[]> {
    const sec = this.sec(market, symbol);
    if (sec) return this.intradaySec(sec, from, to, now);
    const idx = this.index(market, symbol);
    if (!idx) return [];
    const ms = members(idx);
    const per = ms.map((m) => this.intradaySec(m, from, to, now));
    return combine(idx, per, this.anchorPrices(ms));
  }

  async getQuote(market: MarketCode, symbol: string, now = new Date()): Promise<Quote | null> {
    const m = getMarket(market);
    if (!m) return null;
    const from = new Date(now.getTime() - 30 * 86400_000);
    const daily = await this.getDailyBars(market, symbol, from, now, now);
    const last = daily[daily.length - 1];
    const prev = daily[daily.length - 2];
    if (!last || !prev) return null;
    const intra = await this.getIntradayBars(market, symbol, "15m", new Date(last.time * 1000), now, now);
    const lastIntra = intra[intra.length - 1];
    const asOf = new Date(((lastIntra?.time ?? last.time) + BAR_SEC) * 1000).toISOString();
    const change = last.close - prev.close;
    return {
      symbol, market, price: last.close, change: round4(change), changePct: round4((change / prev.close) * 100),
      open: last.open, high: last.high, low: last.low, prevClose: prev.close,
      volume: last.volume, value: last.value, asOf, delayMinutes: m.delayMinutes, source: this.id,
    };
  }

  async getFundamentals(market: MarketCode, symbol: string, now = new Date()): Promise<Fundamentals | null> {
    const sec = this.sec(market, symbol);
    if (!sec) return null;
    const m = getMarket(market)!;
    const r = rng(hash(`${symbol}|fund`));
    const year = new Date(now).getUTCFullYear();
    const daily = await this.getDailyBars(market, symbol, new Date(now.getTime() - 370 * 86400_000), now, now);
    const price = daily[daily.length - 1]?.close ?? sec.basePrice;
    const priceInCcy = m.priceUnit === "fils" ? price / 1000 : price;
    const baseInCcy = m.priceUnit === "fils" ? sec.basePrice / 1000 : sec.basePrice;
    const peBase = SECTOR_PE[sec.sector] * (0.7 + r() * 0.6);
    const eps = baseInCcy / peBase;
    const pbBase = sec.sector === "banks" ? 1.1 + r() : 0.8 + r() * 2.5;
    const bvps = baseInCcy / pbBase;
    const shares = sec.shares * 1e6;
    const growth = sec.market === "EGX" ? 0.22 : 0.07;
    const margin = sec.sector === "banks" ? 0.45 : sec.sector === "real_estate" ? 0.28 : 0.12 + r() * 0.15;
    const ni0 = eps * shares;
    const annualPeriods = Array.from({ length: 5 }, (_, i) => String(year - 5 + i));
    const curQ = Math.floor(new Date(now).getUTCMonth() / 3); // 0-based current quarter
    const quarterPeriods = Array.from({ length: 8 }, (_, i) => {
      const k = year * 4 + curQ - 8 + i; // last 8 completed quarters
      return `Q${(k % 4) + 1} ${Math.floor(k / 4)}`;
    });
    const annual = (base: number, noise = 0.08) =>
      annualPeriods.map((period, i) => ({
        period,
        value: Math.round(base / Math.pow(1 + growth, 4 - i) * (1 + (r() - 0.5) * noise)),
      }));
    const quarterly = (base: number, noise = 0.12) =>
      quarterPeriods.map((period, i) => ({
        period,
        value: Math.round((base / 4) / Math.pow(1 + growth, (7 - i) / 4) * (1 + (r() - 0.5) * noise)),
      }));
    const rev = ni0 / margin;
    const line = (key: string, base: number): { a: StatementLine; q: StatementLine } => ({
      a: { key, values: annual(base) },
      q: { key, values: quarterly(base) },
    });
    const inc = [line("revenue", rev), line("grossProfit", rev * (margin + 0.2)), line("operatingIncome", rev * (margin + 0.08)), line("netIncome", ni0)];
    const equity = bvps * shares;
    const bal = [line("totalAssets", equity * (sec.sector === "banks" ? 9 : 2.1)), line("totalLiabilities", equity * (sec.sector === "banks" ? 8 : 1.1)), line("equity", equity), line("cash", equity * 0.25)];
    const cfo = ni0 * 1.2;
    const cf = [line("operatingCashFlow", cfo), line("capex", -cfo * 0.35), line("freeCashFlow", cfo * 0.65), line("dividendsPaid", -ni0 * 0.35)];
    const dy = sec.sector === "banks" || sec.sector === "telecom" ? 0.035 + r() * 0.04 : r() * 0.05;
    const dividends = Array.from({ length: 5 }, (_, i) => {
      const y = year - i;
      const amount = Math.round(priceInCcy * dy * Math.pow(1 - growth / 2, i) * 1000) / 1000;
      return { exDate: `${y}-04-${String(10 + (i % 15)).padStart(2, "0")}`, payDate: `${y}-04-${String(20 + (i % 8)).padStart(2, "0")}`, amount, yield: Math.round(dy * 10000) / 100 };
    });
    const closes = daily.map((b) => b.close);
    const vols = daily.slice(-20).map((b) => b.volume);
    return {
      symbol, market, currency: m.currency,
      marketCap: Math.round(priceInCcy * shares),
      pe: eps > 0 ? round2(priceInCcy / eps) : null,
      pb: round2(priceInCcy / bvps),
      eps: round4(eps), bvps: round4(bvps),
      dividendYield: Math.round(dy * 10000) / 100,
      beta: round2(0.6 + (hash(sec.symbol + "beta") % 1000) / 1000),
      freeFloat: Math.round((25 + r() * 55) * 10) / 10,
      high52: closes.length ? Math.max(...daily.map((b) => b.high)) : price,
      low52: closes.length ? Math.min(...daily.map((b) => b.low)) : price,
      avgVolume20: Math.round(vols.reduce((a, b) => a + b, 0) / Math.max(1, vols.length)),
      income: { annual: inc.map((x) => x.a), quarterly: inc.map((x) => x.q) },
      balance: { annual: bal.map((x) => x.a), quarterly: bal.map((x) => x.q) },
      cashflow: { annual: cf.map((x) => x.a), quarterly: cf.map((x) => x.q) },
      dividends,
      asOf: now.toISOString(),
      source: this.id,
    };
  }

  async getCorporateActions(market: MarketCode, symbol: string): Promise<CorporateAction[]> {
    return MOCK_ACTIONS.filter((a) => a.market === market && a.symbol === symbol);
  }

  async getNews(filter: { market?: MarketCode; symbol?: string; limit?: number }): Promise<NewsItem[]> {
    const items = mockNews(new Date());
    return items
      .filter((n) => (!filter.market || n.market === filter.market) && (!filter.symbol || n.symbols.includes(filter.symbol)))
      .slice(0, filter.limit ?? 50);
  }

  async getDisclosures(filter: { market?: MarketCode; symbol?: string; limit?: number }): Promise<Disclosure[]> {
    const items = mockDisclosures(new Date());
    return items
      .filter((n) => (!filter.market || n.market === filter.market) && (!filter.symbol || n.symbol === filter.symbol))
      .slice(0, filter.limit ?? 50);
  }
}

const round4 = (x: number) => Math.round(x * 10000) / 10000;

const MOCK_ACTIONS: CorporateAction[] = [
  { symbol: "COMI", market: "EGX", exDate: "2025-04-15", type: "bonus", factor: 0.8, descriptionAr: "توزيع سهم مجاني لكل 4 أسهم", descriptionEn: "1-for-4 bonus share issue" },
  { symbol: "FWRY", market: "EGX", exDate: "2024-06-02", type: "bonus", factor: 0.6667, descriptionAr: "توزيع سهم مجاني لكل سهمين", descriptionEn: "1-for-2 bonus share issue" },
  { symbol: "EAST", market: "EGX", exDate: "2024-10-20", type: "split", factor: 0.5, descriptionAr: "تجزئة السهم بنسبة 1:2", descriptionEn: "2-for-1 stock split" },
];

// ---------- mock news & disclosures (clearly labelled as demo) ----------
function recentDays(n: number, now: Date): string[] {
  const egx = getMarket("EGX")!;
  const today = localDate(now, egx.timezone);
  const all = tradingDays(egx, today);
  return all.slice(-n);
}

function mockNews(now: Date): NewsItem[] {
  const days = recentDays(10, now);
  const egx = ALL_SECURITIES.filter((s) => s.market === "EGX");
  const templates: { ar: (s: Security) => string; en: (s: Security) => string; sent: NewsItem["sentiment"] }[] = [
    { ar: (s) => `${s.nameAr} تعلن توسعات جديدة في السوق المحلي`, en: (s) => `${s.nameEn} announces new local expansion`, sent: "positive" },
    { ar: (s) => `مجلس إدارة ${s.nameAr} يناقش خطة العام المقبل`, en: (s) => `${s.nameEn} board reviews next year's plan`, sent: "neutral" },
    { ar: (s) => `تراجع هوامش ${s.nameAr} بسبب ارتفاع تكلفة المدخلات`, en: (s) => `${s.nameEn} margins squeezed by input costs`, sent: "negative" },
    { ar: (s) => `${s.nameAr} توقع اتفاقية تمويل طويلة الأجل`, en: (s) => `${s.nameEn} signs long-term financing deal`, sent: "positive" },
  ];
  const out: NewsItem[] = [];
  days.forEach((d, di) => {
    const r = rng(hash(`news|${d}`));
    for (let k = 0; k < 3; k++) {
      const s = egx[Math.floor(r() * egx.length)]!;
      const t = templates[Math.floor(r() * templates.length)]!;
      out.push({
        id: `mock-n-${d}-${k}`, market: "EGX", symbols: [s.symbol],
        titleAr: t.ar(s), titleEn: t.en(s),
        bodyAr: `خبر تجريبي للعرض فقط. ${t.ar(s)}.`, bodyEn: `Demo item for display only. ${t.en(s)}.`,
        source: "Demo", url: null,
        publishedAt: new Date(Date.parse(`${d}T08:00:00Z`) + k * 3600_000 + di).toISOString(),
        sentiment: t.sent,
      });
    }
  });
  return out.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

function mockDisclosures(now: Date): Disclosure[] {
  const days = recentDays(15, now);
  const egx = ALL_SECURITIES.filter((s) => s.market === "EGX");
  const out: Disclosure[] = [];
  days.forEach((d) => {
    const r = rng(hash(`disc|${d}`));
    for (let k = 0; k < 2; k++) {
      const s = egx[Math.floor(r() * egx.length)]!;
      const rev = Math.round(s.basePrice * s.shares * (0.08 + r() * 0.1));
      const ni = Math.round(rev * (0.1 + r() * 0.2));
      const yoy = Math.round((r() * 60 - 15) * 10) / 10;
      const qoq = Math.round((r() * 30 - 10) * 10) / 10;
      const reason = yoy >= 0 ? "نمو المبيعات وتحسن الكفاءة التشغيلية" : "ارتفاع تكاليف التمويل وتراجع الطلب";
      out.push({
        id: `mock-d-${d}-${k}`, market: "EGX", symbol: s.symbol, kind: "results",
        titleAr: `${s.nameAr}: نتائج الأعمال المجمعة (بيان تجريبي)`,
        titleEn: `${s.nameEn}: consolidated results (demo filing)`,
        originalText:
          `السادة / البورصة المصرية — تحية طيبة وبعد، نتشرف بإحاطة سيادتكم بأن مجلس إدارة شركة ${s.nameAr} قد اعتمد القوائم المالية المجمعة، ` +
          `وقد بلغت الإيرادات ${rev.toLocaleString("en-US")} مليون جنيه وصافي الربح ${ni.toLocaleString("en-US")} مليون جنيه، ` +
          `بتغير سنوي ${yoy}% وتغير ربعي ${qoq}%، ويرجع ذلك إلى ${reason}. (نص تجريبي لأغراض العرض فقط)`,
        publishedAt: `${d}T13:00:00.000Z`, url: null,
        extracted: { revenue: rev, netIncome: ni, yoyPct: yoy, qoqPct: qoq, reasonAr: reason },
      });
    }
  });
  return out.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}
