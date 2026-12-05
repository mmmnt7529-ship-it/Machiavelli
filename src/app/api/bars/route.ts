import { NextResponse } from "next/server";
import { z } from "zod";
import { getBars, RANGES } from "@/lib/data/repo";
import { getMarket } from "@/lib/markets/calendar";
import type { MarketCode } from "@/lib/markets/types";

export const dynamic = "force-dynamic";

const Q = z.object({
  market: z.string().min(2).max(5),
  symbol: z.string().min(1).max(12),
  range: z.enum(RANGES as [string, ...string[]]).default("1D"),
  interval: z.enum(["15m", "1h", "1d", "1w", "1mo"]).optional(),
  adjusted: z.enum(["0", "1"]).default("1"),
  heikin: z.enum(["0", "1"]).default("0"),
  /** Unix seconds; return only bars at or after this time (polling fallback). */
  since: z.coerce.number().int().positive().optional(),
});

export async function GET(req: Request) {
  const params = Object.fromEntries(new URL(req.url).searchParams);
  const parsed = Q.safeParse(params);
  if (!parsed.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const q = parsed.data;
  const market = getMarket(q.market);
  if (!market) return NextResponse.json({ error: "unknown_market" }, { status: 404 });
  const res = await getBars({
    market: market.code as MarketCode, symbol: q.symbol.toUpperCase(), range: q.range as never,
    interval: q.interval, adjusted: q.adjusted === "1", heikin: q.heikin === "1", since: q.since,
  });
  return NextResponse.json({ ...res, market: market.code, delayMinutes: market.delayMinutes, timezone: market.timezone }, {
    headers: { "Cache-Control": "public, max-age=30" },
  });
}
