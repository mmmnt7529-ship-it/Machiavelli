"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { formatDuration } from "@/lib/format";
import { formatTime } from "@/lib/markets/time";
import type { MarketStatus } from "@/lib/markets/types";
import { usePrefs } from "../providers";
import { TimeText } from "./LiveStatus";

export interface ClockItem {
  code: string; nameAr: string; nameEn: string; timezone: string; status: MarketStatus; nextChange: string | null; holidayReason?: string;
}

const DOT: Record<MarketStatus, string> = {
  open: "var(--up)", pre_open: "var(--warn)", opening_auction: "var(--warn)", closing_auction: "var(--warn)",
  trade_at_last: "var(--warn)", closed: "var(--flat)", holiday: "var(--down)",
};

export function MarketClocks({ items }: { items: ClockItem[] }) {
  const { t, prefs } = usePrefs();
  const router = useRouter();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (now == null) return;
    if (items.some((i) => i.nextChange && Date.parse(i.nextChange) <= now && Date.parse(i.nextChange) > now - 1500)) router.refresh();
  }, [now, items, router]);

  return (
    <ul className="grid grid-cols-2 sm:grid-cols-4 gap-2">
      {items.map((m) => {
        const left = m.nextChange && now != null ? Date.parse(m.nextChange) - now : null;
        const isOpenish = m.status !== "closed" && m.status !== "holiday";
        return (
          <li key={m.code}>
            <Link href={`/market/${m.code}`} className="block card px-3 py-2 hover:bg-surface-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[14px] font-medium truncate">{prefs.locale === "ar" ? m.nameAr : m.nameEn}</span>
                <span className="num text-[12px] text-text-2" suppressHydrationWarning>
                  {now != null ? formatTime(new Date(now), m.timezone, prefs.locale) : ""}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 mt-1 text-[12px]">
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden className="inline-block w-2 h-2 rounded-full" style={{ background: DOT[m.status] }} />
                  {t(`status.${m.status}`)}
                </span>
                <span className="text-text-2" suppressHydrationWarning>
                  {left != null && left > 0 ? <TimeText text={t(isOpenish ? "status.closesIn" : "status.opensIn", { t: "\u0000" })} value={formatDuration(left)} /> : ""}
                </span>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
