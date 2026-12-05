import type { Market, MarketHoliday, MarketSession, MarketStatus, SessionType } from "./types";
import { addDays, localDate, localParts, weekdayOf, zonedToUtc } from "./time";

export interface ResolvedSession {
  type: SessionType;
  start: Date;
  end: Date;
}

export interface StatusInfo {
  status: MarketStatus;
  /** When the status next changes (UTC). */
  nextChange: Date | null;
  /** Open/close of the current or next trading day. */
  dayOpen: Date | null;
  dayClose: Date | null;
  holiday?: MarketHoliday;
  /** Local date of the last completed trading day. */
  lastTradingDay: string | null;
}

const STATUS_BY_SESSION: Record<SessionType, MarketStatus> = {
  pre_open: "pre_open",
  opening_auction: "opening_auction",
  continuous: "open",
  closing_auction: "closing_auction",
  trade_at_last: "trade_at_last",
};

/** Sessions for one local date, after holidays and overrides are applied. */
export function sessionsForDate(
  market: Market,
  dateYmd: string,
  sessions: MarketSession[],
  holidays: MarketHoliday[],
): { sessions: ResolvedSession[]; holiday?: MarketHoliday } {
  const holiday = holidays.find((h) => h.market === market.code && h.date === dateYmd);
  let rows: { type: SessionType; start: string; end: string }[];
  if (holiday) {
    rows = holiday.sessions ?? [];
  } else {
    const wd = weekdayOf(dateYmd);
    rows = sessions.filter((s) => s.market === market.code && s.weekday === wd);
  }
  const resolved = rows
    .map((r) => ({
      type: r.type,
      start: zonedToUtc(dateYmd, r.start, market.timezone),
      end: zonedToUtc(dateYmd, r.end, market.timezone),
    }))
    .sort((a, b) => a.start.getTime() - b.start.getTime());
  return { sessions: resolved, holiday };
}

export function getMarketStatus(
  market: Market,
  now: Date,
  sessions: MarketSession[],
  holidays: MarketHoliday[],
): StatusInfo {
  const today = localDate(now, market.timezone);
  const { sessions: todays, holiday } = sessionsForDate(market, today, sessions, holidays);
  const t = now.getTime();

  const current = todays.find((s) => s.start.getTime() <= t && t < s.end.getTime());
  const lastTradingDay = findLastTradingDay(market, now, sessions, holidays);

  if (current) {
    const idx = todays.indexOf(current);
    // Contiguous sessions: the next change is the end of the current one.
    return {
      status: STATUS_BY_SESSION[current.type],
      nextChange: current.end,
      dayOpen: todays[0]?.start ?? null,
      dayClose: todays[todays.length - 1]?.end ?? null,
      holiday,
      lastTradingDay: idx >= 0 ? today : lastTradingDay,
    };
  }

  // Not in a session: find the next session start within two weeks.
  const laterToday = todays.find((s) => s.start.getTime() > t);
  if (laterToday) {
    return {
      status: "closed",
      nextChange: laterToday.start,
      dayOpen: todays[0]?.start ?? null,
      dayClose: todays[todays.length - 1]?.end ?? null,
      lastTradingDay,
    };
  }
  for (let i = 1; i <= 14; i++) {
    const d = addDays(today, i);
    const next = sessionsForDate(market, d, sessions, holidays);
    if (next.sessions.length) {
      return {
        status: holiday && todays.length === 0 ? "holiday" : "closed",
        nextChange: next.sessions[0]!.start,
        dayOpen: next.sessions[0]!.start,
        dayClose: next.sessions[next.sessions.length - 1]!.end,
        holiday,
        lastTradingDay,
      };
    }
  }
  return { status: "closed", nextChange: null, dayOpen: null, dayClose: null, lastTradingDay };
}

/** The most recent local date (today included, if its session has ended) with trading. */
export function findLastTradingDay(
  market: Market,
  now: Date,
  sessions: MarketSession[],
  holidays: MarketHoliday[],
): string | null {
  const today = localDate(now, market.timezone);
  for (let i = 0; i <= 20; i++) {
    const d = addDays(today, -i);
    const s = sessionsForDate(market, d, sessions, holidays).sessions;
    if (!s.length) continue;
    if (i === 0 && s[0]!.start.getTime() > now.getTime()) continue;
    return d;
  }
  return null;
}

/** Continuous-trading window(s) of a day, used to lay out 15-minute bars. */
export function continuousWindows(
  market: Market,
  dateYmd: string,
  sessions: MarketSession[],
  holidays: MarketHoliday[],
): ResolvedSession[] {
  return sessionsForDate(market, dateYmd, sessions, holidays).sessions.filter(
    (s) => s.type === "continuous",
  );
}

export function isTradingNow(market: Market, now: Date, sessions: MarketSession[], holidays: MarketHoliday[]) {
  const s = getMarketStatus(market, now, sessions, holidays).status;
  return s !== "closed" && s !== "holiday" && s !== "pre_open";
}

export { localParts };
