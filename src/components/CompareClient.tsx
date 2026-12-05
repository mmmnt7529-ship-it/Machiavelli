"use client";

import { CompanyLogo } from "@/components/ui/CompanyLogo";
import { createChart, LineSeries, PriceScaleMode, type IChartApi, type UTCTimestamp } from "lightweight-charts";
import { useEffect, useRef, useState } from "react";
import type { Bar, Fundamentals, Quote } from "@/lib/data/types";
import { formatCompact, formatNumber, formatPct } from "@/lib/format";
import { readColors } from "./chart/theme";
import { usePrefs } from "./providers";
import { SymbolPicker } from "./SymbolPicker";
import { Change, Num } from "./ui/primitives";

interface Item { market: string; symbol: string; nameAr: string; nameEn: string }
const USD_PER: Record<string, number> = { EGP: 1 / 48.5, SAR: 1 / 3.75, AED: 1 / 3.6725, QAR: 1 / 3.64, KWD: 3.25, BHD: 2.65, OMR: 2.6, USD: 1 };
const RANGES = ["1M", "3M", "6M", "1Y", "5Y"] as const;

export function CompareClient() {
  const { t, prefs } = usePrefs();
  const [items, setItems] = useState<Item[]>([
    { market: "EGX", symbol: "COMI", nameAr: "البنك التجاري الدولي", nameEn: "Commercial International Bank" },
    { market: "QSE", symbol: "QNBK", nameAr: "بنك قطر الوطني", nameEn: "Qatar National Bank" },
  ]);
  const [range, setRange] = useState<(typeof RANGES)[number]>("1Y");
  const [ccy, setCcy] = useState("USD");
  const [data, setData] = useState<Record<string, { bars: Bar[]; q?: Quote; f?: Fundamentals }>>({});
  const el = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all(items.map(async (i) => {
      const [b, q, f] = await Promise.all([
        fetch(`/api/bars?market=${i.market}&symbol=${i.symbol}&range=${range}`).then((r) => r.json()),
        fetch(`/api/quote?market=${i.market}&symbol=${i.symbol}`).then((r) => r.json()),
        fetch(`/api/fundamentals?market=${i.market}&symbol=${i.symbol}`).then((r) => (r.ok ? r.json() : undefined)),
      ]);
      return [`${i.market}:${i.symbol}`, { bars: b.bars as Bar[], q, f }] as const;
    })).then((entries) => !cancelled && setData(Object.fromEntries(entries)));
    return () => { cancelled = true; };
  }, [items, range]);

  useEffect(() => {
    if (!el.current) return;
    const c = readColors();
    const ch = createChart(el.current, {
      autoSize: true, layout: { background: { color: c.surface }, textColor: c.text3, attributionLogo: true },
      grid: { vertLines: { color: c.line }, horzLines: { color: c.line } },
      rightPriceScale: { visible: prefs.locale !== "ar", mode: PriceScaleMode.Percentage }, leftPriceScale: { visible: prefs.locale === "ar", mode: PriceScaleMode.Percentage },
    });
    chart.current = ch;
    const palette = [c.brand, c.info, c.up, c.down];
    items.forEach((i, k) => {
      const d = data[`${i.market}:${i.symbol}`];
      if (!d?.bars.length) return;
      const s = ch.addSeries(LineSeries, { color: palette[k % 4], lineWidth: 2, title: i.symbol, priceScaleId: prefs.locale === "ar" ? "left" : "right" });
      s.setData(d.bars.map((b) => ({ time: b.time as UTCTimestamp, value: b.close })));
    });
    ch.timeScale().fitContent();
    return () => ch.remove();
  }, [data, items, prefs.locale]);

  return (
    <div className="flex flex-col gap-4">
      <div className="card p-4 flex flex-col gap-3">
        <div className="flex flex-wrap gap-2 items-center">
          {items.map((i) => (
            <span key={`${i.market}:${i.symbol}`} className="chip !text-[13px]">
              <CompanyLogo market={i.market} symbol={i.symbol} nameAr={i.nameAr} nameEn={i.nameEn} size={20} /> {prefs.locale === "ar" ? i.nameAr : i.nameEn} <bdi dir="ltr" className="num">{i.market}:{i.symbol}</bdi>
              <button aria-label={t("common.delete")} onClick={() => setItems((x) => x.filter((y) => y !== i))}>×</button>
            </span>
          ))}
        </div>
        {items.length < 4 && <SymbolPicker placeholder={t("compare.add")} onPick={(h) => setItems((x) => (x.some((y) => y.symbol === h.symbol && y.market === h.market) ? x : [...x, h].slice(0, 4)))} />}
        <div className="flex flex-wrap gap-2 items-center">
          <div className="seg">{RANGES.map((r) => <button key={r} aria-pressed={range === r} onClick={() => setRange(r)}>{t(`chart.ranges.${r}`)}</button>)}</div>
          <label className="text-[13px] text-text-2 flex items-center gap-2">{t("compare.convert")}
            <select className="input !py-1" value={ccy} onChange={(e) => setCcy(e.target.value)}>{["USD", "EGP", "SAR"].map((c) => <option key={c}>{c}</option>)}</select>
          </label>
        </div>
      </div>
      <div className="card p-2">
        <p className="px-2 text-[13px] text-text-2">{t("compare.relative")}</p>
        <div ref={el} style={{ height: 380 }} />
      </div>
      <div className="relative card p-2 overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>{t("common.name")}</th><th className="n">{t("common.price")}</th><th className="n">{t("common.price")} ({ccy})</th><th className="n">{t("common.changePct")}</th><th className="n">{t(`chart.ranges.${range}`)}</th><th className="n">{t("stock.pe")}</th><th className="n">{t("stock.pb")}</th><th className="n">{t("stock.dy")}</th><th className="n">{t("common.marketCap")} ({ccy})</th></tr></thead>
          <tbody>
            {items.map((i) => {
              const d = data[`${i.market}:${i.symbol}`];
              const fx = d?.f ? (USD_PER[d.f.currency] ?? 0) / (USD_PER[ccy] ?? 1) : 0;
              const unitPx = i.market === "BK" ? (d?.q?.price ?? 0) / 1000 : d?.q?.price ?? 0;
              const first = d?.bars[0]?.close, last = d?.bars[d.bars.length - 1]?.close;
              return (
                <tr key={`${i.market}:${i.symbol}`}>
                  <td><CompanyLogo market={i.market} symbol={i.symbol} nameAr={i.nameAr} nameEn={i.nameEn} size={20} className="align-middle me-2" />{prefs.locale === "ar" ? i.nameAr : i.nameEn} <span className="text-text-2 text-[12px]">{i.market}</span></td>
                  <td className="n">{formatNumber(d?.q?.price, prefs.locale)} <span className="text-[11px] text-text-2">{i.market === "BK" ? t("currency.fils") : d?.f?.currency}</span></td>
                  <td className="n">{formatNumber(unitPx * fx, prefs.locale, 3)}</td>
                  <td className="n"><Change pct={d?.q?.changePct} locale={prefs.locale} /></td>
                  <td className="n">{first && last ? formatPct(((last - first) / first) * 100, prefs.locale) : "—"}</td>
                  <td className="n">{formatNumber(d?.f?.pe, prefs.locale)}</td>
                  <td className="n">{formatNumber(d?.f?.pb, prefs.locale)}</td>
                  <td className="n">{formatNumber(d?.f?.dividendYield, prefs.locale)}%</td>
                  <td className="n"><Num dir="auto">{formatCompact((d?.f?.marketCap ?? 0) * fx, prefs.locale)}</Num></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="px-2 pt-2 text-[12px] text-text-2">{t("portfolio.fxNote")}</p>
      </div>
    </div>
  );
}
