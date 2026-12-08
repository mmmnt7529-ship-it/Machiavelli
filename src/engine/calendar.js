// Trading calendar (Africa/Cairo). Dates are handled as 'YYYY-MM-DD' strings to stay timezone-safe.

const DOW = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

export function parseYMD(s) { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); }
export function ymd(date) { return date.toISOString().slice(0, 10); }
export function addDays(s, n) { const d = parseYMD(s); d.setUTCDate(d.getUTCDate() + n); return ymd(d); }
export function dow(s) { return DOW[parseYMD(s).getUTCDay()]; }

export function holidayOf(s, cfg) {
  const md = s.slice(5);
  const f = cfg.calendar.fixed_holidays.find((h) => h.md === md);
  if (f) return f;
  return cfg.calendar.dated_holidays.find((h) => s >= h.from && s <= h.to) || null;
}

export function isTradingDay(s, cfg) {
  return cfg.exchange.trading_days.includes(dow(s)) && !holidayOf(s, cfg);
}

export function nextTradingDay(s, cfg, inclusive = false) {
  let d = inclusive ? s : addDays(s, 1);
  for (let i = 0; i < 60; i++) { if (isTradingDay(d, cfg)) return d; d = addDays(d, 1); }
  throw new Error('No trading day found within 60 days');
}

/** Date after `n` trading days (settlement date for T+n). */
export function addTradingDays(s, n, cfg) {
  let d = s;
  for (let i = 0; i < n; i++) d = nextTradingDay(d, cfg);
  return d;
}

export function isRamadan(s, cfg) {
  return (cfg.calendar.ramadan_periods || []).some((p) => s >= p.from && s <= p.to);
}

export function sessionTimes(s, cfg) {
  const sch = isRamadan(s, cfg) ? cfg.sessions.ramadan : cfg.sessions.regular;
  const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  return {
    preOpen: toMin(sch.pre_open_start),
    open: toMin(sch.open_uncross),
    continuousEnd: toMin(sch.continuous_end),
    closeEnd: toMin(sch.closing_session_end),
    volumeMultiplier: sch.volume_multiplier ?? 1,
    ramadan: isRamadan(s, cfg),
  };
}

/** Pre-holiday flag: the next calendar day after today that is a weekday-trading day is a holiday. */
export function daysUntilNextSession(s, cfg) {
  const n = nextTradingDay(s, cfg);
  return Math.round((parseYMD(n) - parseYMD(s)) / 86400000);
}
