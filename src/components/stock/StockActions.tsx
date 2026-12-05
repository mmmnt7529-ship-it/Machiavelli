"use client";

import Link from "@/components/ui/Link";
import { useStored, type Watchlist, DEFAULT_COLUMNS } from "@/lib/client/store";
import { usePrefs } from "../providers";

export function WatchButton({ market, symbol }: { market: string; symbol: string }) {
  const { t } = usePrefs();
  const [lists, setLists] = useStored<Watchlist[]>("mb:watchlists", []);
  const inList = lists.some((l) => l.items.some((i) => i.market === market && i.symbol === symbol));
  const toggle = () => {
    setLists((ls) => {
      const base = ls.length ? ls : [{ id: "default", name: t("watchlist.defaultName"), items: [], columns: DEFAULT_COLUMNS }];
      if (inList) return base.map((l) => ({ ...l, items: l.items.filter((i) => !(i.market === market && i.symbol === symbol)) }));
      return base.map((l, i) => (i === 0 ? { ...l, items: [...l.items, { market, symbol }] } : l));
    });
  };
  return (
    <button className={`btn ${inList ? "!text-brand !border-brand" : ""}`} onClick={toggle} aria-pressed={inList}>
      <svg width="14" height="14" viewBox="0 0 16 16" fill={inList ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5" aria-hidden><path d="M8 1.5l1.9 4 4.4.5-3.3 3 .9 4.4L8 11.2 4.1 13.4l.9-4.4-3.3-3 4.4-.5z" /></svg>
      {inList ? t("common.inWatch") : t("common.addWatch")}
    </button>
  );
}

export function AlertButton({ market, symbol }: { market: string; symbol: string }) {
  const { t } = usePrefs();
  return (
    <Link className="btn" href={`/alerts?market=${market}&symbol=${encodeURIComponent(symbol)}`}>
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden><path d="M8 1.5a4 4 0 00-4 4v3L2.5 11h11L12 8.5v-3a4 4 0 00-4-4zM6.5 13a1.5 1.5 0 003 0" /></svg>
      {t("common.alert")}
    </Link>
  );
}
