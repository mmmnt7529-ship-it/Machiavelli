/**
 * Read-side facade used by pages, API routes and AI tools.
 * Reads Timescale when DATABASE_URL is set, otherwise the provider directly.
 * Results are memoised per 15-minute slot, so a burst of visitors costs one
 * provider call per symbol per refresh cycle.
 */
import { getMarket, getCalendar, enabledMarkets } from "../markets/calendar";
import { getMarketStatus } from "../markets/status";
import type { MarketCode } from "../markets/types";
import { heikinAshi, toHourly, toMonthly, toWeekly } from "./aggregate";
import { readBars } from "./db";
import { getProvider } from "./provider";
import type { Bar, CorporateAction, Fundamentals, Interval, Quote } from "./types";
import { ALL_SECURITIES, INDICES, MAIN_INDEX_BY_MARKET, type Security } from "./universe";

export type Range = "1D" | "5D" | "1M" | "3M" | "6M" | "YTD" | "1Y" | "5Y" | "ALL";
export const RANGES: Range[] = ["1D", "5D", "1M", "3M", "6M", "YTD", "1Y", "5Y", "ALL"];
export const DEFAULT_INTERVAL: Record<Range, Interval> = {
  "1D": "15m", "5D": "15m", "1M": "1h", "3M": "1d", "6M": "1d", YTD: "1d", "1Y": "1d", "5Y": "1w", ALL: "1w",
};

const memo = new Map<string, { slot: number; value: unknown }>();
const slotNow = () => Math.floor(Date.now() / (15 * 60_000));

async function cached<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const slot = slotNow();
  const hit = memo.get(key);
  if (hit && hit.slot === slot) return hit.value as T;
  const value = await fn();
  memo.set(key, { slot, value });
  if (memo.size > 5000) memo.clear();
  return value;
}

/** Drop all memoised values (called by the worker after a refresh). */
export function invalidate(prefix?: string) {
  if (!prefix) return memo.clear();
  for (const k of memo.keys()) if (k.startsWith(prefix)) memo.delete(k);
}

export function rangeStart(range: Range, now: Date): Date {
  const d = new Date(now);
  const day = 86400_000;
  switch (range) {
    case "1D": return new Date(now.getTime() - 4 * day); // trimmed to last session below
    case "5D": return new Date(now.getTime() - 9 * day);
    case "1M": return new Date(now.getTime() - 31 * day);
    case "3M": return new Date(now.getTime() - 92 * day);
    case "6M": return new Date(now.getTime() - 183 * day);
    case "YTD": return new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    case "1Y": return new Date(now.getTime() - 366 * day);
    case "5Y": return new Date(now.getTime() - 5 * 366 * day);
    case "ALL": return new Date(Date.UTC(2000, 0, 1));
  }
}

function applyAdjustment(bars: Bar[], actions: CorporateAction[], adjusted: boolean): Bar[] {
  // Provider data is adjusted. For "unadjusted", undo factors before each ex-date.
  if (adjusted || !actions.length) return bars;
  return bars.map((b) => {
    let f = 1;
    for (const a of actions) if (b.time * 1000 < Date.parse(`${a.exDate}T00:00:00Z`)) f *= a.factor;
    if (f === 1) return b;
    return { ...b, open: b.open / f, high: b.high / f, low: b.low / f, close: b.close / f, volume: Math.round(b.volume * f) };
  });
}

export async function getBars(opts: {
  market: MarketCode; symbol: string; range: Range; interval?: Interval; adjusted?: boolean; heikin?: boolean; since?: number;
}): Promise<{ bars: Bar[]; interval: Interval; asOf: string | null; source: string }> {
  const { market, symbol, range } = opts;
  const interval = opts.interval ?? DEFAULT_INTERVAL[range];
  const m = getMarket(market);
  if (!m) return { bars: [], interval, asOf: null, source: "none" };
  const now = new Date();
  const from = rangeStart(range, now);
  const key = `bars:${market}:${symbol}:${range}:${interval}`;
  const p = getProvider();
  let bars = await cached(key, async () => {
    if (interval === "15m" || interval === "1h") {
      const raw = (await readBars(market, symbol, "15m", from, now)) ?? (await p.getIntradayBars(market, symbol, "15m", from, now));
      let b = raw;
      if (range === "1D" && b.length) {
        // Keep only the last trading session.
        const lastDay = new Date(b[b.length - 1]!.time * 1000).toLocaleDateString("en-CA", { timeZone: m.timezone });
        b = b.filter((x) => new Date(x.time * 1000).toLocaleDateString("en-CA", { timeZone: m.timezone }) === lastDay);
      }
      return interval === "1h" ? toHourly(b, m.timezone) : b;
    }
    const daily = (await readBars(market, symbol, "1d", from, now)) ?? (await p.getDailyBars(market, symbol, from, now));
    if (interval === "1w") return toWeekly(daily, m.timezone);
    if (interval === "1mo") return toMonthly(daily, m.timezone);
    return daily;
  });
  const actions = await getCorporateActions(market, symbol);
  bars = applyAdjustment(bars, actions, opts.adjusted !== false);
  if (opts.heikin) bars = heikinAshi(bars);
  if (opts.since) bars = bars.filter((b) => b.time >= opts.since!);
  const last = bars[bars.length - 1];
  return { bars, interval, asOf: last ? new Date(last.time * 1000).toISOString() : null, source: p.id };
}

export async function getCorporateActions(market: MarketCode, symbol: string) {
  return cached(`ca:${market}:${symbol}`, () => getProvider().getCorporateActions(market, symbol));
}

export async function getQuote(market: MarketCode, symbol: string): Promise<Quote | null> {
  return cached(`q:${market}:${symbol}`, () => getProvider().getQuote(market, symbol));
}

export interface Row extends Quote {
  nameAr: string;
  nameEn: string;
  sector: string;
  marketCap: number;
}

export async function getMarketQuotes(market: MarketCode): Promise<Row[]> {
  return cached(`mq:${market}`, async () => {
    const m = getMarket(market)!;
    const secs = ALL_SECURITIES.filter((s) => s.market === market);
    const qs = await Promise.all(secs.map((s) => getQuote(market, s.symbol)));
    return secs.flatMap((s, i) => {
      const q = qs[i];
      if (!q) return [];
      const px = m.priceUnit === "fils" ? q.price / 1000 : q.price;
      return [{ ...q, nameAr: s.nameAr, nameEn: s.nameEn, sector: s.sector, marketCap: px * s.shares * 1e6 }];
    });
  });
}

export async function getAllQuotes(): Promise<Row[]> {
  const ms = enabledMarkets();
  return (await Promise.all(ms.map((m) => getMarketQuotes(m.code)))).flat();
}

export async function getIndexQuote(code: string): Promise<(Quote & { nameAr: string; nameEn: string }) | null> {
  const idx = INDICES.find((i) => i.code === code);
  if (!idx) return null;
  const q = await getQuote(idx.market, idx.code);
  return q ? { ...q, nameAr: idx.nameAr, nameEn: idx.nameEn } : null;
}

export async function getMainIndices() {
  const ms = enabledMarkets();
  const out = await Promise.all(ms.map(async (m) => {
    const code = MAIN_INDEX_BY_MARKET[m.code];
    const q = await getIndexQuote(code);
    const spark = await getBars({ market: m.code, symbol: code, range: "1D" });
    return q ? { ...q, spark: spark.bars.map((b) => b.close) } : null;
  }));
  return out.filter((x): x is NonNullable<typeof x> => !!x);
}

export async function getFundamentals(market: MarketCode, symbol: string): Promise<Fundamentals | null> {
  return cached(`f:${market}:${symbol}`, () => getProvider().getFundamentals(market, symbol));
}

export async function getBreadth(market: MarketCode) {
  const rows = await getMarketQuotes(market);
  return {
    up: rows.filter((r) => r.change > 0).length,
    down: rows.filter((r) => r.change < 0).length,
    flat: rows.filter((r) => r.change === 0).length,
    value: rows.reduce((a, r) => a + r.value, 0),
    volume: rows.reduce((a, r) => a + r.volume, 0),
  };
}

export async function getSectors(market: MarketCode) {
  const rows = await getMarketQuotes(market);
  const map = new Map<string, { sector: string; cap: number; wChange: number; count: number; value: number }>();
  for (const r of rows) {
    const s = map.get(r.sector) ?? { sector: r.sector, cap: 0, wChange: 0, count: 0, value: 0 };
    s.cap += r.marketCap;
    s.wChange += r.changePct * r.marketCap;
    s.count += 1;
    s.value += r.value;
    map.set(r.sector, s);
  }
  return [...map.values()]
    .map((s) => ({ sector: s.sector, changePct: s.wChange / s.cap, count: s.count, value: s.value, cap: s.cap }))
    .sort((a, b) => b.cap - a.cap);
}

export function marketStatus(market: MarketCode, now = new Date()) {
  const m = getMarket(market)!;
  const { sessions, holidays } = getCalendar();
  return getMarketStatus(m, now, sessions, holidays);
}

export function securitiesOf(market: MarketCode): Security[] {
  return ALL_SECURITIES.filter((s) => s.market === market);
}
