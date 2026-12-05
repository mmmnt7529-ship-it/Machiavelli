import { lastOf, sma } from "./analysis/indicators";
import { getBars, getQuote } from "./data/repo";
import { getProvider } from "./data/provider";
import type { MarketCode } from "./markets/types";

export interface Rule { id: string; market: MarketCode; symbol: string; kind: "price_above" | "price_below" | "change_pct" | "unusual_volume" | "sma_cross" | "disclosure"; value?: number; createdAt: string }

/** Evaluate alert rules against the latest data. Returns triggered rule ids with a reason. */
export async function evaluate(rules: Rule[]) {
  const out: { id: string; price: number; asOf: string; detail: string }[] = [];
  for (const r of rules) {
    const q = await getQuote(r.market, r.symbol);
    if (!q) continue;
    let hit = false;
    let detail = "";
    switch (r.kind) {
      case "price_above": hit = r.value != null && q.price >= r.value; detail = `${q.price} >= ${r.value}`; break;
      case "price_below": hit = r.value != null && q.price <= r.value; detail = `${q.price} <= ${r.value}`; break;
      case "change_pct": hit = r.value != null && Math.abs(q.changePct) >= r.value; detail = `${q.changePct.toFixed(2)}%`; break;
      case "unusual_volume": {
        const { bars } = await getBars({ market: r.market, symbol: r.symbol, range: "3M" });
        const avg = bars.slice(-21, -1).reduce((a, b) => a + b.volume, 0) / 20;
        const ratio = avg ? q.volume / avg : 0;
        hit = ratio >= (r.value ?? 3);
        detail = `${ratio.toFixed(1)}x`;
        break;
      }
      case "sma_cross": {
        const { bars } = await getBars({ market: r.market, symbol: r.symbol, range: "1Y" });
        const closes = bars.map((b) => b.close);
        const s = sma(closes, 50);
        const now = lastOf(s), prev = s[s.length - 2];
        const c0 = closes[closes.length - 2], c1 = closes[closes.length - 1];
        if (now != null && prev != null && c0 != null && c1 != null) hit = (c0 - prev) * (c1 - now) < 0;
        detail = `SMA50 ${now?.toFixed(2)}`;
        break;
      }
      case "disclosure": {
        const d = await getProvider().getDisclosures({ market: r.market, symbol: r.symbol, limit: 1 });
        hit = !!d[0] && d[0].publishedAt > r.createdAt;
        detail = d[0]?.titleAr ?? "";
        break;
      }
    }
    if (hit) out.push({ id: r.id, price: q.price, asOf: q.asOf, detail });
  }
  return out;
}
