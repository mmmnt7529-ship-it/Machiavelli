import { z } from "zod";
import { addEmergencyClosure, getCalendar, setCalendar } from "@/lib/markets/calendar";
import { EGX_EXTENDED_SESSION } from "@/lib/markets/config";
import { localDate } from "@/lib/markets/time";
import { getMarket } from "@/lib/markets/calendar";
import { invalidate } from "@/lib/data/repo";
import { getPool } from "@/lib/data/db";

export const dynamic = "force-dynamic";

/** Simple shared-secret guard. Replace with real auth/roles before launch. */
function authorized(req: Request) {
  const token = process.env.ADMIN_TOKEN;
  if (!token) return process.env.NODE_ENV !== "production";
  return req.headers.get("x-admin-token") === token;
}

export async function GET(req: Request) {
  if (!authorized(req)) return Response.json({ error: "forbidden" }, { status: 403 });
  return Response.json(getCalendar());
}

const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("emergency_close"), market: z.string(), reason: z.string().min(2).max(200) }),
  z.object({ action: z.literal("remove_holiday"), market: z.string(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
  z.object({ action: z.literal("add_holiday"), market: z.string(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), reason: z.string().max(200) }),
  z.object({ action: z.literal("egx_extended"), enabled: z.boolean() }),
]);

export async function POST(req: Request) {
  if (!authorized(req)) return Response.json({ error: "forbidden" }, { status: 403 });
  const p = Action.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: "bad_request" }, { status: 400 });
  const a = p.data;
  const cal = getCalendar();
  const pool = await getPool();
  if (a.action === "emergency_close") {
    const m = getMarket(a.market);
    if (!m) return Response.json({ error: "unknown_market" }, { status: 404 });
    const date = localDate(new Date(), m.timezone);
    addEmergencyClosure(m.code, date, a.reason);
    await pool?.query(
      `INSERT INTO market_holidays (market, date, reason, kind) VALUES ($1,$2,$3,'emergency') ON CONFLICT (market, date) DO UPDATE SET reason = EXCLUDED.reason, kind = 'emergency'`,
      [m.code, date, a.reason],
    );
  } else if (a.action === "add_holiday") {
    setCalendar({ holidays: [...cal.holidays.filter((h) => !(h.market === a.market && h.date === a.date)), { market: a.market as never, date: a.date, reason: a.reason, kind: "official" }] });
    await pool?.query(`INSERT INTO market_holidays (market, date, reason, kind) VALUES ($1,$2,$3,'official') ON CONFLICT (market, date) DO NOTHING`, [a.market, a.date, a.reason]);
  } else if (a.action === "remove_holiday") {
    setCalendar({ holidays: cal.holidays.filter((h) => !(h.market === a.market && h.date === a.date)) });
    await pool?.query(`DELETE FROM market_holidays WHERE market = $1 AND date = $2`, [a.market, a.date]);
  } else if (a.action === "egx_extended") {
    const others = cal.sessions.filter((s) => s.market !== "EGX");
    const [type, start, end] = a.enabled ? EGX_EXTENDED_SESSION[0]! : ["continuous", "10:00", "14:30"] as const;
    const egx = [0, 1, 2, 3, 4].map((weekday) => ({ market: "EGX" as const, weekday, type, start, end }));
    setCalendar({ sessions: [...others, ...egx] });
    if (pool) {
      await pool.query(`DELETE FROM market_sessions WHERE market = 'EGX'`);
      for (const s of egx) await pool.query(`INSERT INTO market_sessions (market, weekday, session_type, start_local, end_local) VALUES ($1,$2,$3,$4,$5)`, [s.market, s.weekday, s.type, s.start, s.end]);
    }
  }
  invalidate();
  return Response.json({ ok: true, calendar: getCalendar() });
}
