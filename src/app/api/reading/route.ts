import { getReading } from "@/lib/ai/reading";
import { getMarket } from "@/lib/markets/calendar";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const u = new URL(req.url);
  const m = getMarket(u.searchParams.get("market") ?? "");
  const symbol = (u.searchParams.get("symbol") ?? "").toUpperCase();
  const locale = u.searchParams.get("locale") === "en" ? "en" : "ar";
  if (!m || !symbol) return Response.json({ error: "bad_request" }, { status: 400 });
  const r = await getReading(m.code, symbol, locale);
  return r ? Response.json(r) : Response.json({ error: "no_data" }, { status: 404 });
}
