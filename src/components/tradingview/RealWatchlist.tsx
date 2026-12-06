"use client";

import Link from "@/components/ui/Link";
import { useStored, type Watchlist } from "@/lib/client/store";
import { findSecurity } from "@/lib/data/universe";
import { usePrefs } from "../providers";
import { tvSymbol } from "./config";
import { TVMarketQuotes } from "./widgets";

/** Saved stocks with real TradingView prices; names without free data are listed apart. */
export function RealWatchlist() {
  const { t, prefs } = usePrefs();
  const [lists, , ready] = useStored<Watchlist[]>("mb:watchlists", []);
  if (!ready) return null;
  const items = [...new Map(lists.flatMap((l) => l.items).map((i) => [`${i.market}:${i.symbol}`, i])).values()];
  const name = (m: string, s: string) => { const x = findSecurity(m, s); return x ? (prefs.locale === "ar" ? x.nameAr : x.nameEn) : s; };
  const live = items.flatMap((i) => { const s = tvSymbol(i.market, i.symbol); return s ? [{ s, d: name(i.market, i.symbol) }] : []; });
  const soon = items.filter((i) => !tvSymbol(i.market, i.symbol));
  if (!items.length) {
    return (
      <div className="card p-6 flex flex-col gap-3 items-start">
        <p>{t("watchlist.emptyReal")}</p>
        <Link href="/screener" className="btn btn-brand min-h-11">{t("tv.screens.general")}</Link>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {live.length > 0 && <div className="card p-2"><TVMarketQuotes title={t("watchlist.title")} symbols={live} height={Math.min(160 + live.length * 44, 760)} /></div>}
      {soon.length > 0 && (
        <div className="card p-4">
          <p className="text-text-2 text-[14px] mb-2">{t("watchlist.soonNote")}</p>
          <ul className="flex flex-wrap gap-2">
            {soon.map((i) => <li key={`${i.market}:${i.symbol}`}><Link className="chip" href={`/stock/${i.market}/${encodeURIComponent(i.symbol)}`}>{name(i.market, i.symbol)}</Link></li>)}
          </ul>
        </div>
      )}
    </div>
  );
}
