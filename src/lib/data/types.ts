import type { MarketCode } from "../markets/types";

export type Interval = "15m" | "1h" | "1d" | "1w" | "1mo";

export interface Bar {
  /** Bar start, unix seconds UTC. */
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  /** Traded value in market currency. */
  value: number;
}

export interface Quote {
  symbol: string;
  market: MarketCode;
  price: number;
  change: number;
  changePct: number;
  open: number;
  high: number;
  low: number;
  prevClose: number;
  volume: number;
  value: number;
  /** ISO time of the data point (end of last completed bar). */
  asOf: string;
  delayMinutes: number;
  source: string;
}

export interface StatementLine {
  key: string;
  values: { period: string; value: number }[];
}

export interface Fundamentals {
  symbol: string;
  market: MarketCode;
  currency: string;
  marketCap: number;
  pe: number | null;
  pb: number | null;
  eps: number;
  bvps: number;
  dividendYield: number;
  beta: number;
  freeFloat: number;
  high52: number;
  low52: number;
  avgVolume20: number;
  income: { annual: StatementLine[]; quarterly: StatementLine[] };
  balance: { annual: StatementLine[]; quarterly: StatementLine[] };
  cashflow: { annual: StatementLine[]; quarterly: StatementLine[] };
  dividends: { exDate: string; payDate: string; amount: number; yield: number }[];
  asOf: string;
  source: string;
}

export interface CorporateAction {
  symbol: string;
  market: MarketCode;
  exDate: string;
  type: "split" | "bonus" | "rights" | "cash_dividend";
  /** Price adjustment factor applied to prices before exDate (e.g. 0.8 for 1:4 bonus). */
  factor: number;
  descriptionAr: string;
  descriptionEn: string;
}

export interface NewsItem {
  id: string;
  market: MarketCode;
  symbols: string[];
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  source: string;
  url: string | null;
  publishedAt: string;
  sentiment: "positive" | "neutral" | "negative";
}

export interface Disclosure {
  id: string;
  market: MarketCode;
  symbol: string;
  kind: "results" | "dividend" | "board" | "general_assembly" | "material_event";
  titleAr: string;
  titleEn: string;
  /** Original official text (Arabic for EGX). */
  originalText: string;
  publishedAt: string;
  url: string | null;
  extracted?: { revenue?: number; netIncome?: number; yoyPct?: number; qoqPct?: number; reasonAr?: string };
}

export interface CalendarEvent {
  id: string;
  market: MarketCode;
  symbol?: string;
  date: string;
  kind: "earnings" | "dividend" | "general_assembly" | "ipo" | "holiday";
  titleAr: string;
  titleEn: string;
}

/** Unified interface every data vendor adapter implements. */
export interface MarketDataProvider {
  readonly id: string;
  readonly licensedDelayMinutes: number;
  getQuote(market: MarketCode, symbol: string, now?: Date): Promise<Quote | null>;
  getIntradayBars(market: MarketCode, symbol: string, interval: "15m", from: Date, to: Date, now?: Date): Promise<Bar[]>;
  getDailyBars(market: MarketCode, symbol: string, from: Date, to: Date, now?: Date): Promise<Bar[]>;
  getFundamentals(market: MarketCode, symbol: string, now?: Date): Promise<Fundamentals | null>;
  getCorporateActions(market: MarketCode, symbol: string): Promise<CorporateAction[]>;
  getNews(filter: { market?: MarketCode; symbol?: string; limit?: number }): Promise<NewsItem[]>;
  getDisclosures(filter: { market?: MarketCode; symbol?: string; limit?: number }): Promise<Disclosure[]>;
  /** Optional: URL of the company's logo image, if the vendor has one. */
  getLogoUrl?(market: MarketCode, symbol: string): Promise<string | null>;
}
