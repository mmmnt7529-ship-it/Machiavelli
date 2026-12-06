/**
 * TradingView free widgets: real EGX prices until a licensed data vendor is
 * connected. To remove them, set NEXT_PUBLIC_MARKET_WIDGETS=off (or delete
 * this folder and the three call sites: TickerBar, the stock page and the
 * market page). Everything else keeps using the MarketDataProvider.
 */
import type { MarketCode } from "@/lib/markets/types";
import { ALL_SECURITIES } from "@/lib/data/universe";

export const TV_WIDGETS_ENABLED = process.env.NEXT_PUBLIC_MARKET_WIDGETS !== "off";

/**
 * Markets shown through TradingView widgets. Checked in a browser (Dec 2026):
 * EGX and Boursa Kuwait load; Tadawul, DFM, QSE and Bahrain are refused for
 * widgets, and ADX and Muscat symbols show as invalid. Those six have no free source.
 */
const TV_EXCHANGE: Partial<Record<MarketCode, string>> = { EGX: "EGX", BK: "KSE" };

/** Our index codes → TradingView symbols (EGX70/EGX100 are the equal-weight EWI series). */
const TV_INDEX: Record<string, string> = { EGX30: "EGX30", EGX70: "EGX70EWI", EGX100: "EGX100EWI", BKA: "BKA" };

/** TradingView exchange code for the hotlists widget, or null. */
export function tvExchange(market: string): string | null {
  return TV_WIDGETS_ENABLED ? TV_EXCHANGE[market as MarketCode] ?? null : null;
}

export function usesTradingView(market: string): boolean {
  return TV_WIDGETS_ENABLED && market in TV_EXCHANGE;
}

/** "EGX:COMI" for EGX symbols, null for markets not served by the widgets. */
/** Listed with us but not found on TradingView (checked in a browser, Dec 2026). */
const TV_MISSING = new Set(["EGX:ESRS", "EGX:EKHO"]);

export function tvSymbol(market: string, symbol: string): string | null {
  const ex = TV_EXCHANGE[market as MarketCode];
  if (!TV_WIDGETS_ENABLED || !ex) return null;
  const s = `${ex}:${TV_INDEX[symbol] ?? symbol}`;
  return TV_MISSING.has(s) ? null : s;
}

/** Symbols in the top ticker tape. */
export const TV_TAPE = [
  ["EGX30", "EGX30"], ["EGX70", "EGX70"], ["EGX100", "EGX100"],
  ["COMI", "COMI"], ["TMGH", "TMGH"], ["HRHO", "HRHO"], ["EAST", "EAST"], ["SWDY", "SWDY"],
  ["ETEL", "ETEL"], ["ABUK", "ABUK"], ["EFIH", "EFIH"], ["FWRY", "FWRY"],
] as const;

/** Main index of every market with free widget data (top bar). */
export const TV_TAPE_MARKETS = [["EGX", "EGX30"], ["BK", "BKA"]] as const;

/** TradingView locale codes. */
export const tvLocale = (locale: "ar" | "en") => (locale === "ar" ? "ar_AE" : "en");

/** The first `n` listed companies of a market as TradingView symbols, for the quotes table. */
export function tvQuoteList(market: string, locale: "ar" | "en", n = 20): { s: string; d: string }[] {
  return ALL_SECURITIES.filter((x) => x.market === market).slice(0, n)
    .map((x) => ({ s: tvSymbol(market, x.symbol), d: locale === "ar" ? x.nameAr : x.nameEn }))
    .filter((x): x is { s: string; d: string } => !!x.s);
}

/**
 * TradingView screener markets (all stocks, gainers, losers) and heatmap sources,
 * checked in a browser (Dec 2026). Saudi, Qatar, Bahrain and Oman fall back to the
 * US market in these widgets, so they are left out.
 */
const TV_SCREENER: Partial<Record<MarketCode, string>> = { EGX: "egypt", BK: "kuwait", ADX: "uae", DFM: "uae" };
const TV_HEATMAP: Partial<Record<MarketCode, string>> = { EGX: "AllEG", BK: "AllKW" };
export const tvScreenerMarket = (m: string) => (TV_WIDGETS_ENABLED ? TV_SCREENER[m as MarketCode] ?? null : null);
export const tvHeatmapSource = (m: string) => (TV_WIDGETS_ENABLED ? TV_HEATMAP[m as MarketCode] ?? null : null);
export const SCREENER_MARKETS = ["EGX", "BK", "ADX"] as const;
export const HEATMAP_MARKETS = ["EGX", "BK"] as const;
export const SCREENS = ["general", "top_gainers", "top_losers", "volume_leaders"] as const;
export type Screen = (typeof SCREENS)[number];
