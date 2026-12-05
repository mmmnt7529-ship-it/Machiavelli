import { getReading } from "@/lib/ai/reading";
import { getMarket } from "@/lib/markets/calendar";
import { limitsFor } from "@/lib/server/account";
import { currentUser } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/**
 * Machiavelli's reading. Everyone gets trends, indicators and the summary;
 * the three scenarios and support/resistance levels only with readingFull (Pro).
 */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const m = getMarket(u.searchParams.get("market") ?? "");
  const symbol = (u.searchParams.get("symbol") ?? "").toUpperCase();
  const locale = u.searchParams.get("locale") === "en" ? "en" : "ar";
  if (!m || !symbol) return Response.json({ error: "bad_request" }, { status: 400 });
  const [r, { limits }] = await Promise.all([getReading(m.code, symbol, locale), currentUser().then(limitsFor)]);
  if (!r) return Response.json({ error: "no_data" }, { status: 404 });
  const headers = { "Cache-Control": "private, no-store" };
  if (limits.readingFull) return Response.json({ ...r, full: true }, { headers });
  const { scenarios: _s, ...rest } = r;
  void _s;
  return Response.json({ ...rest, snapshot: { ...r.snapshot, support: [], resistance: [] }, full: false }, { headers });
}
