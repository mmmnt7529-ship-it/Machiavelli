import { getFundamentals } from "@/lib/data/repo";
import { getMarket } from "@/lib/markets/calendar";

export async function GET(req: Request) {
  const u = new URL(req.url);
  const m = getMarket(u.searchParams.get("market") ?? "");
  const s = (u.searchParams.get("symbol") ?? "").toUpperCase();
  if (!m || !s) return Response.json({ error: "bad_request" }, { status: 400 });
  const f = await getFundamentals(m.code, s);
  return f ? Response.json(f) : Response.json({ error: "not_found" }, { status: 404 });
}
