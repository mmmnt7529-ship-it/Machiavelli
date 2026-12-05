import { getFundamentals } from "@/lib/data/repo";
import { limitStatements } from "@/lib/fundamentals-limit";
import { getMarket } from "@/lib/markets/calendar";
import { limitsFor } from "@/lib/server/account";
import { currentUser } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/** Fundamentals with as many years of statements as the visitor's plan allows. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const m = getMarket(u.searchParams.get("market") ?? "");
  const s = (u.searchParams.get("symbol") ?? "").toUpperCase();
  if (!m || !s) return Response.json({ error: "bad_request" }, { status: 400 });
  const [f, { limits }] = await Promise.all([getFundamentals(m.code, s), currentUser().then(limitsFor)]);
  if (!f) return Response.json({ error: "not_found" }, { status: 404 });
  return Response.json({ ...limitStatements(f, limits.financialYears), years: limits.financialYears }, { headers: { "Cache-Control": "private, no-store" } });
}
