"use client";

import { useEffect, useRef, useState } from "react";
import { formatPrice } from "@/lib/format";
import { usePrefs } from "../providers";
import { Change, Num } from "../ui/primitives";

/** Big price that flashes once in the up/down colour when it changes, then settles. */
export function LivePrice({ price, change, changePct, priceUnit, unitLabel, source, asOf }: { price: number; change: number; changePct: number; priceUnit: string; unitLabel: string; source: string; asOf: string }) {
  const { prefs } = usePrefs();
  const prev = useRef(price);
  const [flash, setFlash] = useState<"" | "flash-up" | "flash-down">("");
  useEffect(() => {
    if (price !== prev.current) {
      setFlash(price > prev.current ? "flash-up" : "flash-down");
      prev.current = price;
      const id = setTimeout(() => setFlash(""), 950);
      return () => clearTimeout(id);
    }
  }, [price]);
  return (
    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1" title={`${source} · ${asOf}`}>
      <span className={`rounded px-1 ${flash}`}>
        <Num className="text-[32px] lg:text-[44px] leading-[1.1] font-medium">{formatPrice(price, { priceUnit: priceUnit as never }, prefs.locale)}</Num>
        <span className="ms-2 text-[14px] text-text-2">{unitLabel}</span>
      </span>
      <Change value={change} pct={changePct} locale={prefs.locale} className="text-[18px]" />
    </div>
  );
}
