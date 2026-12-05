/**
 * Tools the assistant may call. Every number the model states must come from
 * one of these. Each result carries `asOf`, `delayMinutes`, `timezone` and
 * `source` so the model can cite them.
 */
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { buildSnapshot } from "../analysis/technical";
import { getBars, getBreadth, getFundamentals, getMarketQuotes, getQuote, getSectors } from "../data/repo";
import { getProvider } from "../data/provider";
import { findSecurity, INDICES, MAIN_INDEX_BY_MARKET } from "../data/universe";
import { getMarket } from "../markets/calendar";
import type { MarketCode } from "../markets/types";
import { parseScreenerText, runScreen, type Filters } from "../screener";
import { search } from "../search";

const MARKETS = ["EGX", "TASI", "ADX", "DFM", "QSE", "BK", "BHB", "MSX"] as const;
const Mkt = z.enum(MARKETS);
const Sym = z.string().min(1).max(12);
const Range = z.enum(["1D", "5D", "1M", "3M", "6M", "YTD", "1Y", "5Y"]);

const marketMeta = (code: MarketCode) => {
  const m = getMarket(code)!;
  return { market: code, timezone: m.timezone, currency: m.currency, priceUnit: m.priceUnit, delayMinutes: m.delayMinutes };
};

const r2 = (x: number | null | undefined) => (x == null ? null : Math.round(x * 100) / 100);

interface ToolDef<S extends z.ZodTypeAny> {
  description: string;
  schema: S;
  json: Record<string, unknown>;
  run: (input: z.infer<S>) => Promise<unknown>;
}

function def<S extends z.ZodTypeAny>(d: ToolDef<S>) {
  return d;
}

const ms = { market: { type: "string", enum: MARKETS }, symbol: { type: "string", description: "Ticker, e.g. COMI, 2222, QNBK, or an index code like EGX30" } };

export const TOOLS = {
  search_symbols: def({
    description: "Find tickers by Arabic or English company name, alias or symbol. Tolerates spelling variants (ارامكو = أرامكو).",
    schema: z.object({ query: z.string().min(1).max(60) }),
    json: { type: "object", properties: { query: { type: "string" } }, required: ["query"] },
    run: async ({ query }) => search(query, 6),
  }),
  get_quote: def({
    description: "Latest delayed quote for a stock or index: price, change, day range, volume, value.",
    schema: z.object({ market: Mkt, symbol: Sym }),
    json: { type: "object", properties: ms, required: ["market", "symbol"] },
    run: async ({ market, symbol }) => {
      const q = await getQuote(market, symbol.toUpperCase());
      if (!q) return { error: "not_found" };
      const sec = findSecurity(market, symbol);
      return { ...marketMeta(market), name: sec ? { ar: sec.nameAr, en: sec.nameEn } : symbol, ...q };
    },
  }),
  get_bars: def({
    description: "OHLCV bars summarised for a range: first/last close, change %, high, low, average volume, and up to 30 sampled closes.",
    schema: z.object({ market: Mkt, symbol: Sym, range: Range }),
    json: { type: "object", properties: { ...ms, range: { type: "string", enum: Range.options } }, required: ["market", "symbol", "range"] },
    run: async ({ market, symbol, range }) => {
      const { bars, interval, asOf, source } = await getBars({ market, symbol: symbol.toUpperCase(), range });
      if (!bars.length) return { error: "no_data" };
      const step = Math.max(1, Math.ceil(bars.length / 30));
      const first = bars[0]!, last = bars[bars.length - 1]!;
      return {
        ...marketMeta(market), symbol, range, interval, asOf, source,
        firstClose: first.close, lastClose: last.close, changePct: r2(((last.close - first.close) / first.close) * 100),
        high: Math.max(...bars.map((b) => b.high)), low: Math.min(...bars.map((b) => b.low)),
        avgVolume: Math.round(bars.reduce((a, b) => a + b.volume, 0) / bars.length),
        sampled: bars.filter((_, i) => i % step === 0 || i === bars.length - 1).map((b) => ({ t: new Date(b.time * 1000).toISOString(), c: b.close })),
      };
    },
  }),
  get_fundamentals: def({
    description: "Valuation and financials: market cap, P/E, P/B, EPS, dividend yield, beta, free float, 52-week range, last 5 years of revenue and net income, last 4 quarters.",
    schema: z.object({ market: Mkt, symbol: Sym }),
    json: { type: "object", properties: ms, required: ["market", "symbol"] },
    run: async ({ market, symbol }) => {
      const f = await getFundamentals(market, symbol.toUpperCase());
      if (!f) return { error: "not_found" };
      const pick = (lines: { key: string; values: { period: string; value: number }[] }[], keys: string[], n: number) =>
        Object.fromEntries(lines.filter((l) => keys.includes(l.key)).map((l) => [l.key, l.values.slice(-n)]));
      return {
        ...marketMeta(market), symbol, asOf: f.asOf, source: f.source, currency: f.currency,
        marketCap: f.marketCap, pe: f.pe, pb: f.pb, eps: f.eps, dividendYieldPct: f.dividendYield, beta: f.beta,
        freeFloatPct: f.freeFloat, high52: f.high52, low52: f.low52, avgVolume20: f.avgVolume20,
        annual: pick(f.income.annual, ["revenue", "netIncome"], 5),
        quarterly: pick(f.income.quarterly, ["revenue", "netIncome"], 4),
        lastDividends: f.dividends.slice(0, 3),
      };
    },
  }),
  get_indicators: def({
    description: "Pre-computed technicals: trend on 15m/daily/weekly, RSI14, MACD 12/26/9, SMA 20/50/200, volume vs 20-day average, support and resistance levels.",
    schema: z.object({ market: Mkt, symbol: Sym }),
    json: { type: "object", properties: ms, required: ["market", "symbol"] },
    run: async ({ market, symbol }) => {
      const s = symbol.toUpperCase();
      const [b15, d, w] = await Promise.all([
        getBars({ market, symbol: s, range: "5D", interval: "15m" }),
        getBars({ market, symbol: s, range: "1Y", interval: "1d" }),
        getBars({ market, symbol: s, range: "5Y", interval: "1w" }),
      ]);
      if (!d.bars.length) return { error: "no_data" };
      const snap = buildSnapshot(b15.bars, d.bars, w.bars);
      return { ...marketMeta(market), symbol: s, source: d.source, ...roundSnap(snap) };
    },
  }),
  screen_stocks: def({
    description: "Screen stocks. Pass structured filters, or `text` with the user's words (Arabic, Egyptian or Gulf dialect) to parse. Percent values are in percent units (4 means 4%).",
    schema: z.object({
      text: z.string().max(200).optional(),
      markets: z.array(Mkt).optional(),
      sectors: z.array(z.string()).optional(),
      peMax: z.number().optional(), peMin: z.number().optional(),
      dyMin: z.number().optional(), pbMax: z.number().optional(),
      rsiMax: z.number().optional(), rsiMin: z.number().optional(),
      limit: z.number().int().min(1).max(25).optional(),
    }),
    json: {
      type: "object",
      properties: {
        text: { type: "string" }, markets: { type: "array", items: { type: "string", enum: MARKETS } },
        sectors: { type: "array", items: { type: "string", enum: ["banks", "financial_services", "real_estate", "basic_resources", "industrial", "telecom", "food", "healthcare", "energy", "construction", "consumer", "travel", "chemicals", "utilities", "insurance", "technology"] } },
        peMax: { type: "number" }, peMin: { type: "number" }, dyMin: { type: "number" }, pbMax: { type: "number" },
        rsiMax: { type: "number" }, rsiMin: { type: "number" }, limit: { type: "integer" },
      },
    },
    run: async (input) => {
      const { text, limit, ...rest } = input;
      const filters: Filters = { ...(text ? parseScreenerText(text) : {}), ...(rest as Filters) };
      const rows = await runScreen(filters);
      return {
        filters, count: rows.length, source: getProvider().id,
        results: rows.slice(0, limit ?? 10).map((r) => ({
          market: r.market, symbol: r.symbol, name: r.nameAr, sector: r.sector, price: r.price, changePct: r2(r.changePct),
          pe: r.pe, pb: r.pb, dividendYieldPct: r.dy, asOf: r.asOf,
        })),
      };
    },
  }),
  get_market_overview: def({
    description: "Market-level view for one exchange: main index quote, breadth (up/down/flat), turnover, sector moves, top gainers/losers and unusual-volume stocks. Use for 'why did the market move' questions.",
    schema: z.object({ market: Mkt }),
    json: { type: "object", properties: { market: { type: "string", enum: MARKETS } }, required: ["market"] },
    run: async ({ market }) => {
      const idxCode = MAIN_INDEX_BY_MARKET[market];
      const [iq, breadth, sectors, rows] = await Promise.all([getQuote(market, idxCode), getBreadth(market), getSectors(market), getMarketQuotes(market)]);
      const sorted = [...rows].sort((a, b) => b.changePct - a.changePct);
      const weight = (r: (typeof rows)[number]) => ({ symbol: r.symbol, name: r.nameAr, changePct: r2(r.changePct), price: r.price, value: r.value });
      return {
        ...marketMeta(market), source: getProvider().id, asOf: iq?.asOf,
        index: iq ? { code: idxCode, level: iq.price, change: r2(iq.change), changePct: r2(iq.changePct) } : null,
        breadth, sectors: sectors.map((s) => ({ sector: s.sector, changePct: r2(s.changePct) })),
        gainers: sorted.slice(0, 5).map(weight), losers: sorted.slice(-5).reverse().map(weight),
        topByValue: [...rows].sort((a, b) => b.value - a.value).slice(0, 5).map(weight),
        otherIndices: INDICES.filter((i) => i.market === market && i.code !== idxCode).map((i) => i.code),
      };
    },
  }),
  get_news: def({
    description: "Recent news for a market or stock, with sentiment labels.",
    schema: z.object({ market: Mkt.optional(), symbol: Sym.optional(), limit: z.number().int().min(1).max(10).optional() }),
    json: { type: "object", properties: { market: { type: "string", enum: MARKETS }, symbol: { type: "string" }, limit: { type: "integer" } } },
    run: async ({ market, symbol, limit }) =>
      (await getProvider().getNews({ market, symbol: symbol?.toUpperCase(), limit: limit ?? 5 })).map((n) => ({
        title: n.titleAr, source: n.source, publishedAt: n.publishedAt, sentiment: n.sentiment, symbols: n.symbols, url: n.url,
      })),
  }),
  get_disclosures: def({
    description: "Official exchange disclosures with extracted figures (revenue, net income, YoY/QoQ change, stated reason).",
    schema: z.object({ market: Mkt.optional(), symbol: Sym.optional(), limit: z.number().int().min(1).max(10).optional() }),
    json: { type: "object", properties: { market: { type: "string", enum: MARKETS }, symbol: { type: "string" }, limit: { type: "integer" } } },
    run: async ({ market, symbol, limit }) =>
      (await getProvider().getDisclosures({ market, symbol: symbol?.toUpperCase(), limit: limit ?? 5 })).map((d) => ({
        symbol: d.symbol, title: d.titleAr, publishedAt: d.publishedAt, kind: d.kind, extracted: d.extracted, url: d.url,
      })),
  }),
  compare: def({
    description: "Compare up to 4 stocks across markets: price, 1Y change, P/E, P/B, yield, market cap in USD.",
    schema: z.object({ items: z.array(z.object({ market: Mkt, symbol: Sym })).min(2).max(4) }),
    json: {
      type: "object",
      properties: { items: { type: "array", minItems: 2, maxItems: 4, items: { type: "object", properties: ms, required: ["market", "symbol"] } } },
      required: ["items"],
    },
    run: async ({ items }) => {
      const { USD_PER } = await import("../screener");
      return Promise.all(items.map(async ({ market, symbol }) => {
        const s = symbol.toUpperCase();
        const [q, f, y] = await Promise.all([getQuote(market, s), getFundamentals(market, s), getBars({ market, symbol: s, range: "1Y" })]);
        const first = y.bars[0]?.close, last = y.bars[y.bars.length - 1]?.close;
        return {
          ...marketMeta(market), symbol: s, name: findSecurity(market, s)?.nameAr ?? s, price: q?.price, asOf: q?.asOf, source: q?.source,
          change1YPct: first && last ? r2(((last - first) / first) * 100) : null, pe: f?.pe, pb: f?.pb, dividendYieldPct: f?.dividendYield,
          marketCapUsd: f ? Math.round(f.marketCap * (USD_PER[f.currency] ?? 0)) : null,
        };
      }));
    },
  }),
} as const;

export type ToolName = keyof typeof TOOLS;

function roundSnap(s: ReturnType<typeof buildSnapshot>) {
  return {
    ...s, rsi14: r2(s.rsi14), sma20: r2(s.sma20), sma50: r2(s.sma50), sma200: r2(s.sma200),
    macd: { line: r2(s.macd.line), signal: r2(s.macd.signal), hist: r2(s.macd.hist) },
    volumeVsAvg20: r2(s.volumeVsAvg20), support: s.support.map(r2), resistance: s.resistance.map(r2),
  };
}

/** Tool definitions for the Messages API (streaming, so eager input streaming on). */
export function toolDefinitions(): Anthropic.Beta.BetaTool[] {
  return (Object.entries(TOOLS as unknown as Record<string, ToolDef<z.ZodTypeAny>>)).map(([name, d]) => ({
    name,
    description: d.description,
    input_schema: d.json as Anthropic.Beta.BetaTool["input_schema"],
    eager_input_streaming: true,
  }));
}

/** Validate then execute. Invalid input returns an error result instead of running. */
export async function executeTool(name: string, input: unknown): Promise<{ ok: boolean; content: string }> {
  const d = (TOOLS as unknown as Record<string, ToolDef<z.ZodTypeAny>>)[name];
  if (!d) return { ok: false, content: JSON.stringify({ error: "unknown_tool" }) };
  const parsed = d.schema.safeParse(input);
  if (!parsed.success) return { ok: false, content: JSON.stringify({ INVALID_JSON: JSON.stringify(input), issues: parsed.error.issues.slice(0, 3) }) };
  try {
    return { ok: true, content: JSON.stringify(await d.run(parsed.data)) };
  } catch (e) {
    return { ok: false, content: JSON.stringify({ error: "tool_failed", message: (e as Error).message }) };
  }
}
