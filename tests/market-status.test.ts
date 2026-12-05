/**
 * Acceptance: the status of all eight markets on a normal week, at the
 * edges of each session, on weekends (UAE trades Monday–Friday, the others
 * Sunday–Thursday) and on a holiday.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_HOLIDAYS, DEFAULT_SESSIONS, MARKETS } from "../src/lib/markets/config";
import { getMarketStatus } from "../src/lib/markets/status";
import { zonedToUtc } from "../src/lib/markets/time";

// A week with no seeded holidays: Sun 2026-11-08 … Sat 2026-11-14.
const SUN = "2026-11-08", MON = "2026-11-09", FRI = "2026-11-13", SAT = "2026-11-14";

const at = (code: string, ymd: string, hhmm: string, holidays = DEFAULT_HOLIDAYS) => {
  const m = MARKETS.find((x) => x.code === code)!;
  return getMarketStatus(m, zonedToUtc(ymd, hhmm, m.timezone), DEFAULT_SESSIONS, holidays);
};

/** [market, mid-session time, first session start, status at that start, last session end, weekdays] */
const CASES: [string, string, string, string, string, "sun-thu" | "mon-fri"][] = [
  ["EGX", "12:00", "10:00", "open", "14:30", "sun-thu"],
  ["TASI", "12:00", "09:30", "opening_auction", "15:20", "sun-thu"],
  ["ADX", "12:00", "09:30", "pre_open", "15:00", "mon-fri"],
  ["DFM", "12:00", "09:30", "pre_open", "15:00", "mon-fri"],
  ["QSE", "11:00", "09:00", "pre_open", "13:15", "sun-thu"],
  ["BK", "11:00", "09:00", "open", "13:15", "sun-thu"],
  ["BHB", "11:00", "09:15", "pre_open", "13:00", "sun-thu"],
  ["MSX", "12:00", "09:30", "pre_open", "15:00", "sun-thu"],
];

test("all eight markets are configured and enabled", () => {
  assert.deepEqual(MARKETS.map((m) => m.code).sort(), ["ADX", "BHB", "BK", "DFM", "EGX", "MSX", "QSE", "TASI"]);
  for (const m of MARKETS) assert.ok(m.enabled, `${m.code} enabled`);
});

for (const [code, mid, start, startStatus, end, week] of CASES) {
  test(`${code}: weekday session, edges and weekend`, () => {
    const workday = week === "mon-fri" ? MON : SUN;
    assert.equal(at(code, workday, mid).status, "open", "mid-session is open");
    assert.equal(at(code, workday, start).status, startStatus, "first session starts on time");
    const before = at(code, workday, "08:00");
    assert.equal(before.status, "closed", "closed before the first session");
    assert.equal(before.nextChange?.getTime(), zonedToUtc(workday, start, MARKETS.find((m) => m.code === code)!.timezone).getTime());
    const after = at(code, workday, end);
    assert.equal(after.status, "closed", "closed at the end of the last session");
    assert.equal(after.lastTradingDay, workday, "today counts as the last trading day once it ends");

    // Weekend: UAE trades Friday and rests Saturday–Sunday; the others rest Friday–Saturday.
    assert.equal(at(code, SAT, mid).status, "closed", "Saturday closed everywhere");
    if (week === "mon-fri") {
      assert.equal(at(code, FRI, mid).status, "open", "UAE trades on Friday");
      assert.equal(at(code, SUN, mid).status, "closed", "UAE is closed on Sunday");
    } else {
      assert.equal(at(code, FRI, mid).status, "closed", "closed on Friday");
      assert.equal(at(code, SUN, mid).status, "open", "open on Sunday");
    }
  });
}

test("a holiday shows as holiday and is skipped for the last trading day", () => {
  const holidays = [...DEFAULT_HOLIDAYS, { market: "QSE" as const, date: SUN, reason: "test", kind: "official" as const }];
  const s = at("QSE", SUN, "11:00", holidays);
  assert.equal(s.status, "holiday");
  assert.equal(s.lastTradingDay, "2026-11-05"); // previous Thursday
  // Other markets are unaffected.
  assert.equal(at("TASI", SUN, "12:00", holidays).status, "open");
});

test("UAE National Day 2026-12-02 (a Wednesday) closes ADX and DFM only", () => {
  assert.equal(at("ADX", "2026-12-02", "12:00").status, "holiday");
  assert.equal(at("DFM", "2026-12-02", "12:00").status, "holiday");
  assert.equal(at("TASI", "2026-12-02", "12:00").status, "open");
});
