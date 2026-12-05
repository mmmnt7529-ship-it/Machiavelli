import { NextResponse } from "next/server";
import { getQuote } from "@/lib/data/repo";
import { getMarket } from "@/lib/markets/calendar";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const u = new URL(req.url);
  const market = getMarket(u.searchParams.get("market") ?? "");
  const symbol = (u.searchParams.get("symbol") ?? "").toUpperCase();
  if (!market || !symbol) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const q = await getQuote(market.code, symbol);
  if (!q) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json(q);
}
