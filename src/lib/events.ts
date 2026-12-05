import "server-only";
import { getCalendar, getMarket } from "./markets/calendar";
import { addDays, localDate } from "./markets/time";
import type { MarketCode } from "./markets/types";
import type { CalendarEvent } from "./data/types";
import { getProvider, isDemoData } from "./data/provider";
import { ALL_SECURITIES } from "./data/universe";

function h(s: string) {
  let x = 2166136261;
  for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619);
  return x >>> 0;
}

/**
 * Upcoming corporate and market events between `from` and `from + days`.
 * Holidays always come from the live calendar store (DB / admin).
 * Corporate events come from the provider's dividends and, in demo mode, from a
 * deterministic schedule clearly flagged as demo.
 */
export async function getEvents(opts: { market?: MarketCode; days?: number; now?: Date } = {}): Promise<CalendarEvent[]> {
  const now = opts.now ?? new Date();
  const days = opts.days ?? 45;
  const egx = getMarket("EGX")!;
  const from = localDate(now, egx.timezone);
  const to = addDays(from, days);
  const inRange = (d: string) => d >= from && d <= to;
  const out: CalendarEvent[] = [];

  for (const hol of getCalendar().holidays) {
    if ((opts.market && hol.market !== opts.market) || !inRange(hol.date)) continue;
    out.push({ id: `hol-${hol.market}-${hol.date}`, market: hol.market, date: hol.date, kind: "holiday", titleAr: hol.reason, titleEn: hol.reason });
  }

  const secs = ALL_SECURITIES.filter((s) => !opts.market || s.market === opts.market);
  const provider = getProvider();
  for (const s of secs) {
    const f = await provider.getFundamentals(s.market, s.symbol, now);
    for (const d of f?.dividends ?? []) {
      if (inRange(d.exDate)) out.push({ id: `div-${s.market}-${s.symbol}-${d.exDate}`, market: s.market, symbol: s.symbol, date: d.exDate, kind: "dividend", titleAr: `${s.nameAr}: تاريخ استحقاق توزيع ${d.amount}`, titleEn: `${s.nameEn}: ex-dividend ${d.amount}` });
    }
    if (isDemoData()) {
      const k = h(`${s.market}|${s.symbol}|ev`);
      const offE = k % days;
      out.push({ id: `ern-${s.market}-${s.symbol}`, market: s.market, symbol: s.symbol, date: addDays(from, offE), kind: "earnings", titleAr: `${s.nameAr}: موعد متوقع لإعلان النتائج (تجريبي)`, titleEn: `${s.nameEn}: expected results date (demo)` });
      if (k % 5 === 0) {
        const offG = (k >>> 8) % days;
        out.push({ id: `ga-${s.market}-${s.symbol}`, market: s.market, symbol: s.symbol, date: addDays(from, offG), kind: "general_assembly", titleAr: `${s.nameAr}: جمعية عامة عادية (تجريبي)`, titleEn: `${s.nameEn}: ordinary general assembly (demo)` });
      }
    }
  }
  if (isDemoData() && (!opts.market || opts.market === "EGX")) {
    out.push({ id: "ipo-demo-1", market: "EGX", date: addDays(from, 18), kind: "ipo", titleAr: "طرح عام أولي لشركة تجريبية في قطاع التكنولوجيا المالية (تجريبي)", titleEn: "IPO of a demo fintech company (demo)" });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.market.localeCompare(b.market));
}
