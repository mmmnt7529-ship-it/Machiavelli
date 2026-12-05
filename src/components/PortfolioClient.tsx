"use client";

import { CompanyLogo } from "@/components/ui/CompanyLogo";
import Link from "@/components/ui/Link";
import { useMemo, useState } from "react";
import { useStored, type Trade } from "@/lib/client/store";
import { useQuotes } from "@/lib/client/useQuotes";
import { formatCompact, formatNumber, formatPct, formatSigned } from "@/lib/format";
import { usePrefs } from "./providers";
import { useAccount } from "@/lib/client/account";
import { SymbolPicker } from "./SymbolPicker";
import { ProLock } from "./ui/ProLock";
import { Num } from "./ui/primitives";

const CCY: Record<string, string> = { EGX: "EGP", TASI: "SAR", ADX: "AED", DFM: "AED", QSE: "QAR", BK: "KWD", BHB: "BHD", MSX: "OMR" };
const USD_PER: Record<string, number> = { EGP: 1 / 48.5, SAR: 1 / 3.75, AED: 1 / 3.6725, QAR: 1 / 3.64, KWD: 3.25, BHD: 2.65, OMR: 2.6, USD: 1 };

/** The portfolio is a Pro feature: free users see what it is and a lock; any saved trades stay untouched. */
export function PortfolioClient() {
  const { t } = usePrefs();
  const account = useAccount();
  if (!account) return <p className="text-text-2" aria-busy="true">{t("common.loading")}</p>;
  if (!account.limits.portfolio) return <ProLock text={t("lock.portfolio")} />;
  return <Portfolio />;
}

function Portfolio() {
  const { t, prefs } = usePrefs();
  const [trades, setTrades, ready] = useStored<Trade[]>("mb:trades", []);
  const [unified, setUnified] = useState("EGP");
  const [draft, setDraft] = useState<{ market: string; symbol: string; qty: string; price: string; date: string } | null>(null);
  const quotes = useQuotes(trades.map((x) => ({ market: x.market, symbol: x.symbol })));
  const L = prefs.locale;

  const positions = useMemo(() => {
    const map = new Map<string, { market: string; symbol: string; qty: number; cost: number }>();
    for (const tr of trades) {
      const k = `${tr.market}:${tr.symbol}`;
      const p = map.get(k) ?? { market: tr.market, symbol: tr.symbol, qty: 0, cost: 0 };
      p.qty += tr.qty;
      p.cost += tr.qty * tr.price;
      map.set(k, p);
    }
    return [...map.values()].map((p) => {
      const q = quotes[`${p.market}:${p.symbol}`];
      const div = p.market === "BK" ? 1000 : 1; // fils -> KWD
      const value = q ? (p.qty * q.price) / div : 0;
      const cost = p.cost / div;
      const fx = (USD_PER[CCY[p.market]!] ?? 0) / (USD_PER[unified] ?? 1);
      return { ...p, q, value, costLocal: cost, pl: value - cost, plPct: cost ? ((value - cost) / cost) * 100 : 0, valueU: value * fx, plU: (value - cost) * fx };
    });
  }, [trades, quotes, unified]);
  const totalU = positions.reduce((a, p) => a + p.valueU, 0);
  const plU = positions.reduce((a, p) => a + p.plU, 0);
  const group = (key: (p: (typeof positions)[number]) => string) => {
    const m = new Map<string, number>();
    for (const p of positions) m.set(key(p), (m.get(key(p)) ?? 0) + p.valueU);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };

  if (!ready) return <p className="text-text-2">{t("common.loading")}</p>;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid md:grid-cols-3 gap-4">
        <div className="card p-4"><div className="text-[13px] text-text-2">{t("common.value")} ({unified})</div><Num className="text-[28px]">{formatNumber(totalU, L)}</Num></div>
        <div className="card p-4"><div className="text-[13px] text-text-2">{t("portfolio.pl")} · {t("portfolio.plUnified")}</div><Num className={`text-[28px] ${plU >= 0 ? "up" : "down"}`}>{(plU >= 0 ? "▲ " : "▼ ") + formatSigned(plU, L)}</Num></div>
        <div className="card p-4 flex flex-col gap-2">
          <label className="text-[13px] text-text-2">{t("common.currency")}</label>
          <select className="input" value={unified} onChange={(e) => setUnified(e.target.value)}>{["EGP", "USD", "SAR", "AED"].map((c) => <option key={c}>{c}</option>)}</select>
          <p className="text-[11px] text-text-2">{t("portfolio.fxNote")}</p>
        </div>
      </div>

      <div className="card p-4 flex flex-col gap-3">
        <h2 className="!text-[18px]">{t("portfolio.addTrade")}</h2>
        {!draft ? (
          <SymbolPicker onPick={(h) => setDraft({ market: h.market, symbol: h.symbol, qty: "", price: "", date: new Date().toISOString().slice(0, 10) })} />
        ) : (
          <form className="grid grid-cols-2 md:grid-cols-5 gap-2 items-end" onSubmit={(e) => {
            e.preventDefault();
            const qty = Number(draft.qty), price = Number(draft.price);
            if (!qty || !price) return;
            setTrades([...trades, { id: crypto.randomUUID(), market: draft.market, symbol: draft.symbol, qty, price, date: draft.date }]);
            setDraft(null);
          }}>
            <div className="num">{draft.market}:{draft.symbol}</div>
            <label className="flex flex-col text-[12px] text-text-2">{t("portfolio.qty")}<input className="input num" type="number" step="any" value={draft.qty} onChange={(e) => setDraft({ ...draft, qty: e.target.value })} required /></label>
            <label className="flex flex-col text-[12px] text-text-2">{t("portfolio.cost")}{draft.market === "BK" ? ` (${t("currency.fils")})` : ""}<input className="input num" type="number" step="any" value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value })} required /></label>
            <label className="flex flex-col text-[12px] text-text-2">{t("portfolio.date")}<input className="input num" type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} /></label>
            <div className="flex gap-2"><button className="btn btn-brand">{t("common.save")}</button><button type="button" className="btn" onClick={() => setDraft(null)}>{t("common.cancel")}</button></div>
          </form>
        )}
      </div>

      {positions.length === 0 ? <p className="text-text-2">{t("portfolio.empty")}</p> : (
        <>
          <div className="relative card p-2 overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>{t("common.name")}</th><th className="n">{t("portfolio.qty")}</th><th className="n">{t("common.price")}</th><th className="n">{t("common.value")}</th><th className="n">{t("portfolio.pl")} · {t("portfolio.plLocal")}</th><th className="n">{t("portfolio.pl")} ({unified})</th><th /></tr></thead>
              <tbody>
                {positions.map((p) => (
                  <tr key={`${p.market}:${p.symbol}`}>
                    <td><span className="flex items-center gap-2"><CompanyLogo market={p.market} symbol={p.symbol} nameAr={p.q?.nameAr ?? p.symbol} nameEn={p.q?.nameEn} size={32} /><span><Link href={`/stock/${p.market}/${p.symbol}`}>{p.q ? (L === "ar" ? p.q.nameAr : p.q.nameEn) : p.symbol}</Link> <span className="text-[12px] text-text-2">{CCY[p.market]}</span></span></span></td>
                    <td className="n">{formatNumber(p.qty, L, 0)}</td>
                    <td className="n">{formatNumber(p.q?.price, L)}</td>
                    <td className="n">{formatNumber(p.value, L)}</td>
                    <td className={`n ${p.pl >= 0 ? "up" : "down"}`}>{p.pl >= 0 ? "▲" : "▼"} {formatSigned(p.pl, L)} ({formatPct(p.plPct, L)})</td>
                    <td className={`n ${p.plU >= 0 ? "up" : "down"}`}>{formatSigned(p.plU, L)}</td>
                    <td><button className="text-text-2 hover:text-down" aria-label={t("common.delete")} onClick={() => setTrades(trades.filter((x) => !(x.market === p.market && x.symbol === p.symbol)))}>×</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            {([["portfolio.byMarket", group((p) => p.market)], ["portfolio.bySector", group((p) => (p.q?.sector ? t(`sectors.${p.q.sector}`) : "—"))]] as const).map(([title, rows]) => (
              <div key={title} className="card p-4">
                <h3 className="!text-[16px] mb-2">{t(title)}</h3>
                {rows.map(([k, v]) => (
                  <div key={k} className="mb-2">
                    <div className="flex justify-between text-[13px]"><span>{k}</span><Num>{formatPct((v / (totalU || 1)) * 100, L, 1).replace("+", "")}</Num></div>
                    <div className="h-1.5 bg-surface-2 rounded"><div className="h-full rounded bg-info" style={{ width: `${(v / (totalU || 1)) * 100}%` }} /></div>
                  </div>
                ))}
                <p className="text-[12px] text-text-2"><Num dir="auto">{formatCompact(totalU, L)}</Num> {unified}</p>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
