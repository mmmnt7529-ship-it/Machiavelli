"use client";

import Link from "@/components/ui/Link";
import { Change, Num, Sparkline } from "../ui/primitives";
import { formatNumber } from "@/lib/format";
import { usePrefs } from "../providers";

export interface TickerItem {
  market: string; symbol: string; nameAr: string; nameEn: string; price: number; change: number; changePct: number; spark: number[];
}

/** Strip of the eight main indices. Never moves on its own; swipe or scroll to see more. */
export function TickerBar({ items }: { items: TickerItem[] }) {
  const { prefs, t } = usePrefs();
  return (
    <nav aria-label={t("nav.indices")} className="border-b border-line bg-surface">
      <div className="hscroll">
    {items.map((i) => (
      <Link
        key={i.symbol}
        href={`/market/${i.market}`}
        className="flex items-center gap-3 px-4 py-2 min-h-11 border-e border-line shrink-0 hover:bg-surface-2"
      >
        <span className="text-[13px] text-text-2 whitespace-nowrap">{prefs.locale === "ar" ? i.nameAr : i.nameEn}</span>
        <Num className="text-[14px]">{formatNumber(i.price, prefs.locale)}</Num>
        <Change value={i.change} pct={i.changePct} locale={prefs.locale} className="text-[12px]" />
        <Sparkline values={i.spark} width={56} height={18} />
      </Link>
    ))}
      </div>
    </nav>
  );
}
