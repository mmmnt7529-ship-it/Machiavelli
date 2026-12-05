/**
 * Live calendar store. Seeded from config; when DATABASE_URL is set the admin
 * API writes to market_sessions / market_holidays and calls reloadCalendar().
 * In memory mode, admin edits mutate these arrays directly.
 */
import { DEFAULT_HOLIDAYS, DEFAULT_SESSIONS, MARKETS } from "./config";
import type { Market, MarketHoliday, MarketSession } from "./types";

interface CalendarState {
  sessions: MarketSession[];
  holidays: MarketHoliday[];
  markets: Market[];
}

const g = globalThis as unknown as { __mbCalendar?: CalendarState };

function state(): CalendarState {
  if (!g.__mbCalendar) {
    g.__mbCalendar = {
      sessions: [...DEFAULT_SESSIONS],
      holidays: [...DEFAULT_HOLIDAYS],
      markets: MARKETS.map((m) => ({ ...m })),
    };
  }
  return g.__mbCalendar;
}

export function getCalendar(): CalendarState {
  return state();
}

export function setCalendar(next: Partial<CalendarState>) {
  Object.assign(state(), next);
}

export function getMarket(code: string): Market | undefined {
  return state().markets.find((m) => m.code === code.toUpperCase());
}

export function enabledMarkets(): Market[] {
  return state().markets.filter((m) => m.enabled).sort((a, b) => a.order - b.order);
}

/** Emergency closure: add a holiday for today (local date) with no sessions. */
export function addEmergencyClosure(market: Market["code"], dateYmd: string, reason: string) {
  const s = state();
  s.holidays = s.holidays.filter((h) => !(h.market === market && h.date === dateYmd));
  s.holidays.push({ market, date: dateYmd, reason, kind: "emergency" });
}
