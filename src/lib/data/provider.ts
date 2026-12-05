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
