import { MockProvider } from "./mock";
import { TwelveDataProvider } from "./twelvedata";
import type { MarketDataProvider } from "./types";

const g = globalThis as unknown as { __mbProvider?: MarketDataProvider };

/** The configured vendor. Swap vendors with MARKET_DATA_PROVIDER, no code changes. */
export function getProvider(): MarketDataProvider {
  if (g.__mbProvider) return g.__mbProvider;
  const id = process.env.MARKET_DATA_PROVIDER ?? "mock";
  let p: MarketDataProvider;
  if (id === "twelvedata" && process.env.TWELVEDATA_API_KEY) {
    p = new TwelveDataProvider(process.env.TWELVEDATA_API_KEY);
  } else {
    p = new MockProvider();
  }
  g.__mbProvider = p;
  return p;
}

export function isDemoData(): boolean {
  return getProvider().id === "mock";
}

/**
 * True when demo numbers must not be shown: the mock provider in production,
 * unless DEMO_NUMBERS=show. Pages then show only TradingView data or a
 * "coming soon" card. Development and tests keep the demo numbers
 * (DEMO_NUMBERS=hide turns this on locally).
 */
export function demoHidden(): boolean {
  const mode = process.env.DEMO_NUMBERS ?? (process.env.NODE_ENV === "production" ? "hide" : "show");
  return isDemoData() && mode === "hide";
}

const PROVIDER_NAMES: Record<string, { ar: string; en: string }> = {
  mock: { ar: "بيانات تجريبية", en: "Demo data" },
  twelvedata: { ar: "Twelve Data", en: "Twelve Data" },
};

/** The data vendor's name as shown next to every price. */
export function providerName(locale: "ar" | "en"): string {
  const id = getProvider().id;
  return PROVIDER_NAMES[id]?.[locale] ?? id;
}
