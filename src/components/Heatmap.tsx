"use client";

import { CompanyLogo } from "@/components/ui/CompanyLogo";
import Link from "@/components/ui/Link";
import { useMemo, useState } from "react";
import { formatPct } from "@/lib/format";
import { squarify } from "@/lib/treemap";
import { usePrefs } from "./providers";

export interface HeatItem { market: string; symbol: string; nameAr: string; nameEn: string; changePct: number; weight: number; sector: string }

/** Tiles sized by market cap, coloured by % change (with sign text, never colour alone). */
export function Heatmap({ items, markets, initial = "EGX", height = 420, allowAll = false }: { items: HeatItem[]; markets: { code: string; nameAr: string; nameEn: string }[]; initial?: string; height?: number; allowAll?: boolean }) {
  const { t, prefs } = usePrefs();
  const [m, setM] = useState(initial);
  const W = 1000, H = height;
  const shown = useMemo(() => (m === "ALL" ? items : items.filter((i) => i.market === m)), [items, m]);
  const rects = useMemo(() => squarify(shown, (i) => i.weight, W, H), [shown, H]);
  const color = (pct: number) => {
    const k = Math.min(1, Math.abs(pct) / 4);
    const base = pct > 0 ? "var(--up)" : pct < 0 ? "var(--down)" : "var(--flat)";
    // Capped at 52% so tile text keeps a 4.5:1 contrast in both themes (WCAG AA).
    return `color-mix(in srgb, ${base} ${Math.round(14 + k * 38)}%, var(--surface))`;
  };
  return (
    <div>
      <div className="flex flex-wrap gap-1 mb-3" role="tablist">
        {allowAll && (
          <button role="tab" aria-selected={m === "ALL"} className={`chip ${m === "ALL" ? "!text-brand !border-brand" : ""}`} onClick={() => setM("ALL")}>
            {t("heatmap.allMarkets")}
          </button>
        )}
        {markets.map((mk) => (
          <button key={mk.code} role="tab" aria-selected={m === mk.code} className={`chip ${m === mk.code ? "!text-brand !border-brand" : ""}`} onClick={() => setM(mk.code)}>
            {prefs.locale === "ar" ? mk.nameAr : mk.nameEn}
          </button>
        ))}
      </div>
      <div className="relative w-full overflow-hidden rounded" style={{ aspectRatio: `${W} / ${H}`, direction: "ltr" }}>
        {rects.map((r) => {
          const i = r.item;
          const big = r.w * r.h > 9000;
          return (
            <Link
              key={`${i.market}:${i.symbol}`}
              href={`/stock/${i.market}/${encodeURIComponent(i.symbol)}`}
              title={`${prefs.locale === "ar" ? i.nameAr : i.nameEn} ${formatPct(i.changePct, prefs.locale)}`}
              className="absolute flex flex-col items-center justify-center text-center overflow-hidden border border-bg hover:brightness-110"
              style={{ left: `${(r.x / W) * 100}%`, top: `${(r.y / H) * 100}%`, width: `${(r.w / W) * 100}%`, height: `${(r.h / H) * 100}%`, background: color(i.changePct) }}
            >
              {r.w > 45 && r.h > 28 && (
                <>
                  {r.h > 64 && r.w > 60 && <CompanyLogo market={i.market} symbol={i.symbol} nameAr={i.nameAr} nameEn={i.nameEn} size={big && r.h > 110 ? 32 : 20} className="mb-1" />}
                  <span className={`num ${big ? "text-[14px]" : "text-[11px]"} font-medium text-text`}>{i.symbol}</span>
                  <span className={`num ${big ? "text-[13px]" : "text-[10px]"} text-text`}>{formatPct(i.changePct, prefs.locale)}</span>
                </>
              )}
            </Link>
          );
        })}
      </div>
      <p className="mt-2 text-[12px] text-text-2">{t("heatmap.sizeBy")}</p>
    </div>
  );
}
