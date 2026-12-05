"use client";

import { CompanyLogo } from "@/components/ui/CompanyLogo";
import Link from "@/components/ui/Link";
import { useEffect, useState } from "react";
import type { Filters, ScreenRow } from "@/lib/screener";
import { formatCompact, formatNumber } from "@/lib/format";
import { useAccount } from "@/lib/client/account";
import { usePrefs } from "./providers";
import { LockIcon, ProLock } from "./ui/ProLock";
import { Change, Num } from "./ui/primitives";

const MARKETS = ["EGX", "TASI", "ADX", "DFM", "QSE", "BK", "BHB", "MSX"];
const SECTORS = ["banks", "financial_services", "real_estate", "basic_resources", "industrial", "telecom", "food", "healthcare", "energy", "construction", "consumer", "travel", "chemicals", "utilities", "technology"];
/** Change % is a basic filter; the others need Pro. */
const BASIC_NUMERIC = new Set<keyof Filters>(["changeMin", "changeMax"]);
const NUMERIC: [keyof Filters, string][] = [["peMin", "stock.pe"], ["peMax", "stock.pe"], ["pbMax", "stock.pb"], ["dyMin", "stock.dy"], ["rsiMin", "RSI"], ["rsiMax", "RSI"], ["changeMin", "common.changePct"], ["changeMax", "common.changePct"]];

export function ScreenerClient() {
  const { t, prefs } = usePrefs();
  const [text, setText] = useState("");
  const [filters, setFilters] = useState<Filters>({ markets: ["EGX"] });
  const [rows, setRows] = useState<ScreenRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [parsedBy, setParsedBy] = useState<string | null>(null);
  const account = useAccount();
  const advanced = !!account?.limits.screenerAdvanced;
  const textOk = !!account?.limits.screenerText;

  const run = async (body: { text?: string; filters?: Filters }) => {
    setBusy(true);
    const r = await fetch("/api/screener", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok) { setBusy(false); return; }
    const d = (await r.json()) as { filters: Filters; rows: ScreenRow[]; parsedBy: string };
    setFilters(d.filters);
    setRows(d.rows);
    setParsedBy(body.text ? d.parsedBy : null);
    setBusy(false);
  };
  useEffect(() => { run({ filters: { markets: ["EGX"] } }); }, []);

  const toggle = (k: "markets" | "sectors", v: string) =>
    setFilters((f) => {
      const cur = (f[k] ?? []) as string[];
      return { ...f, [k]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] };
    });
  const setNum = (k: keyof Filters, v: string) => setFilters((f) => ({ ...f, [k]: v === "" ? undefined : Number(v) }));

  return (
    <div className="flex flex-col gap-4">
      <form className="card p-4 flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) run({ text }); }}>
        <label htmlFor="nl" className="text-[14px] text-text-2">{t("screener.nl")}</label>
        {account && !textOk ? (
          <ProLock text={t("lock.screenerAdvanced")} />
        ) : (
          <div className="flex gap-2">
            <input id="nl" className="input flex-1 min-h-11" value={text} onChange={(e) => setText(e.target.value)} placeholder={t("screener.nlExample")} />
            <button className="btn btn-brand min-h-11" disabled={busy || !account}>{t("screener.apply")}</button>
          </div>
        )}
        {parsedBy && <p className="text-[12px] text-text-2">{parsedBy === "ai" ? t("ai.generatedBy") : t("ai.ruleBased")}</p>}
      </form>

      <div className="card p-4 flex flex-col gap-3">
        <div className="flex flex-wrap gap-1">
          {MARKETS.map((m) => (
            <button key={m} type="button" className={`chip ${filters.markets?.includes(m as never) ? "!text-brand !border-brand" : ""}`} aria-pressed={!!filters.markets?.includes(m as never)} onClick={() => toggle("markets", m)}>{m}</button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1">
          {SECTORS.map((s) => (
            <button key={s} type="button" className={`chip ${filters.sectors?.includes(s as never) ? "!text-brand !border-brand" : ""}`} aria-pressed={!!filters.sectors?.includes(s as never)} onClick={() => toggle("sectors", s)}>{t(`sectors.${s}`)}</button>
          ))}
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {NUMERIC.map(([k, label]) => {
            const locked = !advanced && !BASIC_NUMERIC.has(k);
            return (
              <label key={k} className="flex flex-col text-[12px] text-text-2">
                <span className="flex items-center gap-1">{locked && <LockIcon size={12} />}{label.includes(".") ? t(label) : label} · {String(k).endsWith("Min") ? t("screener.min") : t("screener.max")}</span>
                <input type="number" step="any" className="input num min-h-11" disabled={locked} aria-describedby={locked ? "screener-lock" : undefined}
                  value={(filters[k] as number | undefined) ?? ""} onChange={(e) => setNum(k, e.target.value)} />
              </label>
            );
          })}
        </div>
        {account && !advanced && <div id="screener-lock"><ProLock compact text={t("lock.screenerAdvanced")} /></div>}
        <div className="flex gap-2">
          <button className="btn btn-brand" onClick={() => run({ filters })} disabled={busy}>{t("screener.apply")}</button>
          <button className="btn" onClick={() => { setText(""); run({ filters: { markets: ["EGX"] } }); }}>{t("screener.reset")}</button>
        </div>
      </div>

      <div className="card p-2">
        <p className="px-2 py-1 text-[13px] text-text-2">{rows ? t("screener.results", { n: rows.length }) : t("common.loading")}</p>
        <div className="relative overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr><th>{t("common.name")}</th><th>{t("common.market")}</th><th>{t("common.sector")}</th><th className="n">{t("common.price")}</th><th className="n">{t("common.changePct")}</th><th className="n">{t("stock.pe")}</th><th className="n">{t("stock.pb")}</th><th className="n">{t("stock.dy")}</th><th className="n">RSI</th><th className="n">{t("common.marketCap")} (USD)</th></tr>
            </thead>
            <tbody>
              {rows?.map((r) => (
                <tr key={`${r.market}:${r.symbol}`}>
                  <td><Link href={`/stock/${r.market}/${encodeURIComponent(r.symbol)}`} className="flex items-center gap-2 leading-tight"><CompanyLogo market={r.market} symbol={r.symbol} nameAr={r.nameAr} nameEn={r.nameEn} size={32} /><span className="flex flex-col"><span>{prefs.locale === "ar" ? r.nameAr : r.nameEn}</span><bdi dir="ltr" className="num text-[12px] text-text-2">{r.symbol}</bdi></span></Link></td>
                  <td>{r.market}</td>
                  <td className="text-text-2">{t(`sectors.${r.sector}`)}</td>
                  <td className="n">{formatNumber(r.price, prefs.locale)}</td>
                  <td className="n"><Change pct={r.changePct} locale={prefs.locale} /></td>
                  <td className="n">{formatNumber(r.pe, prefs.locale)}</td>
                  <td className="n">{formatNumber(r.pb, prefs.locale)}</td>
                  <td className="n">{formatNumber(r.dy, prefs.locale)}%</td>
                  <td className="n">{formatNumber(r.rsi14, prefs.locale, 1)}</td>
                  <td className="n"><Num dir="auto">{formatCompact(r.marketCapUsd, prefs.locale)}</Num></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
