"use client";
import { useEffect, useState } from "react";
import { useLive } from "@/components/providers";

export interface LiveQuote {
  symbol: string; market: string; price: number; change: number; changePct: number; volume: number; value: number;
  high: number; low: number; asOf: string; source: string; nameAr: string; nameEn: string; sector: string | null; priceUnit: string;
}

/** Batch quotes for a set of symbols, refetched after every 15-minute update. */
export function useQuotes(items: { market: string; symbol: string }[]) {
  const live = useLive();
  const key = items.map((i) => `${i.market}:${i.symbol}`).sort().join(",");
  const [quotes, setQuotes] = useState<Record<string, LiveQuote>>({});
  useEffect(() => {
    if (!key) return setQuotes({});
    let cancelled = false;
    fetch(`/api/quotes?items=${encodeURIComponent(key)}`)
      .then((r) => r.json())
      .then((qs: LiveQuote[]) => !cancelled && setQuotes(Object.fromEntries(qs.map((q) => [`${q.market}:${q.symbol}`, q]))));
    return () => { cancelled = true; };
  }, [key, live.version]);
  return quotes;
}
