import { enabledMarkets, getCalendar } from "./markets/calendar";
import { getMarketStatus } from "./markets/status";
import type { ClockItem } from "@/components/layout/MarketClocks";

export function clockItems(now = new Date()): ClockItem[] {
  const { sessions, holidays } = getCalendar();
  return enabledMarkets().map((m) => {
    const s = getMarketStatus(m, now, sessions, holidays);
    return {
      code: m.code, nameAr: m.nameAr, nameEn: m.nameEn, timezone: m.timezone, status: s.status,
      nextChange: s.nextChange?.toISOString() ?? null, holidayReason: s.holiday?.reason,
    };
  });
}
