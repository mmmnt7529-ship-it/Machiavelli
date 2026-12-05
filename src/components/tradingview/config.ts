/**
 * TradingView free widgets: real EGX prices until a licensed data vendor is
 * connected. To remove them, set NEXT_PUBLIC_MARKET_WIDGETS=off (or delete
 * this folder and the three call sites: TickerBar, the stock page and the
 * market page). Everything else keeps using the MarketDataProvider.
 */
import type { MarketCode } from "@/lib/markets/types";

export const TV_WIDGETS_ENABLED = process.env.NEXT_PUBLIC_MARKET_WIDGETS !== "off";

/** Markets shown through TradingView widgets. EGX only for now. */
const TV_EXCHANGE: Partial<Record<MarketCode, string>> = { EGX: "EGX" };

/** Our index codes → TradingView symbols (EGX70/EGX100 are the equal-weight EWI series). */
const TV_INDEX: Record<string, string> = { EGX30: "EGX30", EGX70: "EGX70EWI", EGX100: "EGX100EWI" };

export function usesTradingView(market: string): boolean {
  return TV_WIDGETS_ENABLED && market in TV_EXCHANGE;
}

/** "EGX:COMI" for EGX symbols, null for markets not served by the widgets. */
export function tvSymbol(market: string, symbol: string): string | null {
  const ex = TV_EXCHANGE[market as MarketCode];
  if (!TV_WIDGETS_ENABLED || !ex) return null;
  return `${ex}:${TV_INDEX[symbol] ?? symbol}`;
}

/** Symbols in the top ticker tape. */
export const TV_TAPE = [
  ["EGX30", "EGX30"], ["EGX70", "EGX70"], ["EGX100", "EGX100"],
  ["COMI", "COMI"], ["TMGH", "TMGH"], ["HRHO", "HRHO"], ["EAST", "EAST"], ["SWDY", "SWDY"],
  ["ETEL", "ETEL"], ["ABUK", "ABUK"], ["EFIH", "EFIH"], ["FWRY", "FWRY"],
] as const;

/** TradingView locale codes. */
export const tvLocale = (locale: "ar" | "en") => (locale === "ar" ? "ar_AE" : "en");
