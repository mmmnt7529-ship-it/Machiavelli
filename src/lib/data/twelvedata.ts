/**
 * Twelve Data adapter (REST). Covers quotes and OHLC bars. Twelve Data lists
 * EGX on its end-of-day plan; public redistribution requires their
 * redistribution add-on. Fundamentals, disclosures and Arabic news come from
 * other adapters (Argaam / EGX feed), so those methods return empty here.
 *
 * Not verified against a live key in this repository: check symbol and
 * exchange codes per market before enabling it.
 */
import { getMarket } from "../markets/calendar";
import type { MarketCode } from "../markets/types";
import type { Bar, CorporateAction, Disclosure, Fundamentals, MarketDataProvider, NewsItem, Quote } from "./types";

const EXCHANGE: Record<MarketCode, string> = {
  EGX: "EGX", TASI: "Tadawul", ADX: "ADX", DFM: "DFM", QSE: "QSE", BK: "Boursa Kuwait", BHB: "BHB", MSX: "MSM",
};

interface TdValue { datetime: string; open: string; high: string; low: string; close: string; volume?: string }

export class TwelveDataProvider implements MarketDataProvider {
  readonly id = "twelvedata";
  readonly licensedDelayMinutes = 15;
  constructor(private apiKey: string, private base = "https://api.twelvedata.com") {}

  private async call<T>(path: string, params: Record<string, string>): Promise<T> {
    const url = new URL(path, this.base);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    url.searchParams.set("apikey", this.apiKey);
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error(`twelvedata ${path} ${res.status}`);
    const json = (await res.json()) as T & { status?: string; message?: string };
    if (json.status === "error") throw new Error(`twelvedata: ${json.message}`);
    return json;
  }

  private toBars(values: TdValue[], tz: string): Bar[] {
    return values
      .map((v) => {
        // Twelve Data returns exchange-local datetimes when timezone=Exchange.
        const iso = v.datetime.length === 10 ? `${v.datetime}T00:00:00` : v.datetime.replace(" ", "T");
        const local = new Date(`${iso}Z`);
        const offset = new Date(local.toLocaleString("en-US", { timeZone: tz })).getTime() - new Date(local.toLocaleString("en-US", { timeZone: "UTC" })).getTime();
        const close = Number(v.close);
        const volume = Number(v.volume ?? 0);
        return {
          time: Math.floor((local.getTime() - offset) / 1000),
          open: Number(v.open), high: Number(v.high), low: Number(v.low), close, volume, value: volume * close,
        };
      })
      .sort((a, b) => a.time - b.time);
  }

  async getQuote(market: MarketCode, symbol: string): Promise<Quote | null> {
    const m = getMarket(market);
    if (!m) return null;
    const q = await this.call<Record<string, string>>("/quote", { symbol, exchange: EXCHANGE[market] });
    const price = Number(q.close);
    const prev = Number(q.previous_close);
    return {
      symbol, market, price, change: price - prev, changePct: ((price - prev) / prev) * 100,
      open: Number(q.open), high: Number(q.high), low: Number(q.low), prevClose: prev,
      volume: Number(q.volume ?? 0), value: Number(q.volume ?? 0) * price,
      asOf: new Date(Number(q.timestamp) * 1000).toISOString(), delayMinutes: this.licensedDelayMinutes, source: this.id,
    };
  }

  async getIntradayBars(market: MarketCode, symbol: string, _i: "15m", from: Date, to: Date): Promise<Bar[]> {
    const m = getMarket(market)!;
    const r = await this.call<{ values: TdValue[] }>("/time_series", {
      symbol, exchange: EXCHANGE[market], interval: "15min", timezone: "Exchange",
      start_date: from.toISOString().slice(0, 19).replace("T", " "), end_date: to.toISOString().slice(0, 19).replace("T", " "),
      outputsize: "5000",
    });
    return this.toBars(r.values ?? [], m.timezone);
  }

  async getDailyBars(market: MarketCode, symbol: string, from: Date, to: Date): Promise<Bar[]> {
    const m = getMarket(market)!;
    const r = await this.call<{ values: TdValue[] }>("/time_series", {
      symbol, exchange: EXCHANGE[market], interval: "1day", timezone: "Exchange",
      start_date: from.toISOString().slice(0, 10), end_date: to.toISOString().slice(0, 10), outputsize: "5000",
    });
    return this.toBars(r.values ?? [], m.timezone);
  }

  /** GET /logo → { meta, url }. Empty url when Twelve Data has no logo for the symbol. */
  async getLogoUrl(market: MarketCode, symbol: string): Promise<string | null> {
    const r = await this.call<{ url?: string }>("/logo", { symbol, exchange: EXCHANGE[market] });
    return r.url && /^https:\/\//.test(r.url) ? r.url : null;
  }

  async getFundamentals(): Promise<Fundamentals | null> { return null; }
  async getCorporateActions(): Promise<CorporateAction[]> { return []; }
  async getNews(): Promise<NewsItem[]> { return []; }
  async getDisclosures(): Promise<Disclosure[]> { return []; }
}
