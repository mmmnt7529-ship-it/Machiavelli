"use client";

import { CompanyLogo } from "@/components/ui/CompanyLogo";
import Link from "@/components/ui/Link";
import { useState } from "react";
import { DEFAULT_COLUMNS, useStored, type Watchlist } from "@/lib/client/store";
import { useQuotes } from "@/lib/client/useQuotes";
import { formatCompact, formatNumber } from "@/lib/format";
import { useAccount } from "@/lib/client/account";
import { usePrefs } from "./providers";
import { ProLock } from "./ui/ProLock";
import { SymbolPicker } from "./SymbolPicker";
import { Change, Num } from "./ui/primitives";

const ALL_COLS = ["price", "changePct", "change", "high", "low", "volume", "value", "sector", "asOf"];

export function WatchlistClient() {
  const { t, prefs } = usePrefs();
  const [lists, setLists, ready] = useStored<Watchlist[]>("mb:watchlists", []);
  const [active, setActive] = useState(0);
  const [drag, setDrag] = useState<number | null>(null);
  const [showCols, setShowCols] = useState(false);
  const all = lists.length ? lists : [{ id: "default", name: t("watchlist.defaultName"), items: [], columns: DEFAULT_COLUMNS }];
  const list = all[Math.min(active, all.length - 1)]!;
  const quotes = useQuotes(list.items);
  const update = (fn: (l: Watchlist) => Watchlist) => setLists(all.map((l) => (l.id === list.id ? fn(l) : l)));
  // Plan limits (null = unlimited). Lists already over a limit (after a downgrade) are kept, not trimmed.
  const account = useAccount();
  const maxLists = account?.limits.watchlists ?? null;
  const maxItems = account?.limits.watchlistItems ?? null;
  const canAddList = maxLists == null || all.length < maxLists;
  const canAddItem = maxItems == null || list.items.length < maxItems;

  if (!ready) return <p className="text-text-2">{t("common.loading")}</p>;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-1 items-center">
        {all.map((l, i) => (
          <button key={l.id} className={`chip !text-[13px] !py-1 ${i === active ? "!text-brand !border-brand" : ""}`} onClick={() => setActive(i)}>{l.name} ({l.items.length})</button>
        ))}
        {canAddList
          ? <button className="btn !py-1 min-h-11" onClick={() => { const name = prompt(t("watchlist.new")); if (name) { setLists([...all, { id: crypto.randomUUID(), name, items: [], columns: DEFAULT_COLUMNS }]); setActive(all.length); } }}>+ {t("watchlist.new")}</button>
          : <ProLock compact text={t("lock.watchlists", { n: maxLists ?? 0 })} />}
        {all.length > 1 && <button className="btn !py-1 text-down" onClick={() => { setLists(all.filter((l) => l.id !== list.id)); setActive(0); }}>{t("common.delete")}</button>}
        <div className="relative ms-auto">
          <button className="btn !py-1" onClick={() => setShowCols((s) => !s)}>{t("watchlist.columns")}</button>
          {showCols && (
            <div className="absolute end-0 mt-1 card p-2 z-20 w-48">
              {ALL_COLS.map((c) => (
                <label key={c} className="flex gap-2 items-center text-sm">
                  <input type="checkbox" checked={list.columns.includes(c)} onChange={() => update((l) => ({ ...l, columns: l.columns.includes(c) ? l.columns.filter((x) => x !== c) : [...l.columns, c] }))} />
                  {colLabel(c, t)}
                </label>
              ))}
            </div>
          )}
        </div>
      </div>
      {!canAddItem ? <ProLock text={t("lock.watchlistItems", { n: maxItems ?? 0 })} /> : <SymbolPicker onPick={(h) => update((l) => (l.items.some((i) => i.symbol === h.symbol && i.market === h.market) ? l : { ...l, items: [...l.items, { market: h.market, symbol: h.symbol }] }))} />}
      {list.items.length === 0 ? (
        <p className="text-text-2">{t("watchlist.empty")}</p>
      ) : (
        <div className="relative card p-2 overflow-x-auto">
          <table className="tbl">
            <thead><tr><th aria-label="drag" /><th>{t("common.name")}</th>{list.columns.map((c) => <th key={c} className={c === "sector" ? "" : "n"}>{colLabel(c, t)}</th>)}<th /></tr></thead>
            <tbody>
              {list.items.map((it, idx) => {
                const q = quotes[`${it.market}:${it.symbol}`];
                return (
                  <tr key={`${it.market}:${it.symbol}`} draggable onDragStart={() => setDrag(idx)} onDragOver={(e) => e.preventDefault()}
                    onDrop={() => { if (drag == null || drag === idx) return; update((l) => { const items = [...l.items]; const [m] = items.splice(drag, 1); items.splice(idx, 0, m!); return { ...l, items }; }); setDrag(null); }}
                    className={drag === idx ? "opacity-50" : ""}>
                    <td className="cursor-grab text-text-3" aria-hidden>⋮⋮</td>
                    <td><Link href={`/stock/${it.market}/${encodeURIComponent(it.symbol)}`} className="flex items-center gap-2 leading-tight"><CompanyLogo market={it.market} symbol={it.symbol} nameAr={q?.nameAr ?? it.symbol} nameEn={q?.nameEn} size={32} /><span className="flex flex-col"><span>{q ? (prefs.locale === "ar" ? q.nameAr : q.nameEn) : it.symbol}</span><span className="num text-[12px] text-text-2">{it.market}:{it.symbol}</span></span></Link></td>
                    {list.columns.map((c) => (
                      <td key={c} className={c === "sector" ? "text-text-2" : "n"}>
                        {!q ? "—" : c === "price" ? formatNumber(q.price, prefs.locale) : c === "changePct" ? <Change pct={q.changePct} locale={prefs.locale} /> : c === "change" ? <Change value={q.change} locale={prefs.locale} />
                          : c === "high" ? formatNumber(q.high, prefs.locale) : c === "low" ? formatNumber(q.low, prefs.locale) : c === "volume" ? <Num dir="auto">{formatCompact(q.volume, prefs.locale)}</Num>
                          : c === "value" ? <Num dir="auto">{formatCompact(q.value, prefs.locale)}</Num> : c === "sector" ? (q.sector ? t(`sectors.${q.sector}`) : "") : new Date(q.asOf).toISOString().slice(11, 16) + " UTC"}
                      </td>
                    ))}
                    <td><button aria-label={t("common.delete")} className="text-text-2 hover:text-down" onClick={() => update((l) => ({ ...l, items: l.items.filter((_, j) => j !== idx) }))}>×</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function colLabel(c: string, t: (k: string) => string) {
  return ({ price: t("common.price"), changePct: t("common.changePct"), change: t("common.change"), high: t("stock.dayHigh"), low: t("stock.dayLow"), volume: t("common.volume"), value: t("common.value"), sector: t("common.sector"), asOf: t("common.asOf") } as Record<string, string>)[c] ?? c;
}
