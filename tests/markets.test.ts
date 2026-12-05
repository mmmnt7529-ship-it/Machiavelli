import { test } from "node:test";
import assert from "node:assert/strict";
import { MARKETS, DEFAULT_SESSIONS, DEFAULT_HOLIDAYS } from "../src/lib/markets/config";
import { getMarketStatus, findLastTradingDay } from "../src/lib/markets/status";
import { zonedToUtc, localDate, weekdayOf, addDays } from "../src/lib/markets/time";
import { nextRun } from "../src/lib/live/schedule";

const egx = MARKETS.find((m) => m.code === "EGX")!;
const st = (iso: string) => getMarketStatus(egx, new Date(iso), DEFAULT_SESSIONS, DEFAULT_HOLIDAYS);

test("Cairo wall time converts with and without DST", () => {
  assert.equal(zonedToUtc("2026-12-06", "10:00", "Africa/Cairo").toISOString(), "2026-12-06T08:00:00.000Z"); // UTC+2
  assert.equal(zonedToUtc("2026-07-05", "10:00", "Africa/Cairo").toISOString(), "2026-07-05T07:00:00.000Z"); // UTC+3 (DST)
  assert.equal(zonedToUtc("2026-12-06", "10:00", "Asia/Riyadh").toISOString(), "2026-12-06T07:00:00.000Z");
});

test("calendar helpers", () => {
  assert.equal(weekdayOf("2026-12-05"), 6); // Saturday
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(localDate(new Date("2026-12-05T23:30:00Z"), "Africa/Cairo"), "2026-12-06");
});

test("EGX is open Sunday 11:00 Cairo, closed Saturday", () => {
  assert.equal(st("2026-12-06T09:00:00Z").status, "open");
  const sat = st("2026-12-05T10:00:00Z");
  assert.equal(sat.status, "closed");
  assert.equal(sat.nextChange?.toISOString(), "2026-12-06T08:00:00.000Z");
  assert.equal(sat.lastTradingDay, "2026-12-03");
});

test("EGX closes at 14:30 Cairo", () => {
  assert.equal(st("2026-12-06T12:29:00Z").status, "open");
  assert.notEqual(st("2026-12-06T12:31:00Z").status, "open");
});

test("holidays close the market and are skipped when looking back", () => {
  const h = DEFAULT_HOLIDAYS.find((x) => x.market === "EGX" && weekdayOf(x.date) <= 4 && !x.sessions?.length);
  assert.ok(h, "need a weekday EGX holiday in the seed");
  const noon = zonedToUtc(h.date, "11:00", egx.timezone);
  assert.equal(getMarketStatus(egx, noon, DEFAULT_SESSIONS, DEFAULT_HOLIDAYS).status, "holiday");
  const last = findLastTradingDay(egx, zonedToUtc(addDays(h.date, 1), "16:00", egx.timezone), DEFAULT_SESSIONS, DEFAULT_HOLIDAYS);
  assert.notEqual(last, h.date);
});

test("worker schedule: quarter hour + 60 s", () => {
  const t = Date.parse("2026-12-06T09:07:00Z");
  assert.equal(new Date(nextRun(t)).toISOString(), "2026-12-06T09:16:00.000Z");
  assert.equal(new Date(nextRun(Date.parse("2026-12-06T09:00:30Z"))).toISOString(), "2026-12-06T09:01:00.000Z");
  assert.equal(new Date(nextRun(Date.parse("2026-12-06T09:01:00Z"))).toISOString(), "2026-12-06T09:16:00.000Z");
});
