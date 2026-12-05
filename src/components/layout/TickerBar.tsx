"use client";

import Link from "@/components/ui/Link";
import { Change, Num, Sparkline } from "../ui/primitives";
import { formatNumber } from "@/lib/format";
import { usePrefs } from "../providers";

export interface TickerItem {
  market: string; symbol: string; nameAr: string; nameEn: string; price: number; change: number; changePct: number; spark: number[];
}

/** Fixed strip of the eight main indices. Auto-scrolls on mobile, pauses on touch. */
export function TickerBar({ items }: { items: TickerItem[] }) {
  const { prefs } = usePrefs();
  const row = (dup: boolean) =>
    items.map((i) => (
      <Link
        key={`${i.symbol}${dup ? "-d" : ""}`}
        href={`/market/${i.market}`}
        aria-hidden={dup || undefined}
        tabIndex={dup ? -1 : undefined}
        className="flex items-center gap-3 px-4 py-2 border-e border-line shrink-0 hover:bg-surface-2"
      >
        <span className="text-[13px] text-text-2 whitespace-nowrap">{prefs.locale === "ar" ? i.nameAr : i.nameEn}</span>
        <Num className="text-[14px]">{formatNumber(i.price, prefs.locale)}</Num>
        <Change value={i.change} pct={i.changePct} locale={prefs.locale} className="text-[12px]" />
        <Sparkline values={i.spark} width={56} height={18} />
      </Link>
    ));
  return (
    <div className="marquee border-b border-line bg-surface overflow-hidden" tabIndex={0}>
      <div className="marquee-track flex w-max lg:w-full lg:overflow-x-auto">
        {row(false)}
        <div className="flex lg:hidden">{row(true)}</div>
      </div>
    </div>
  );
}
