import { getFundamentals } from "@/lib/data/repo";
import { limitStatements, statementsCsv } from "@/lib/fundamentals-limit";
import { createT, getMessages } from "@/lib/i18n";
import { getMarket } from "@/lib/markets/calendar";
import { limitsFor } from "@/lib/server/account";
import { currentUser } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/** Excel-compatible export of the financial statements (Pro). */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const m = getMarket(u.searchParams.get("market") ?? "");
  const s = (u.searchParams.get("symbol") ?? "").toUpperCase();
  const locale = u.searchParams.get("locale") === "en" ? "en" : "ar";
  if (!m || !s) return Response.json({ error: "bad_request" }, { status: 400 });
  const { limits } = await limitsFor(await currentUser());
  if (!limits.financialExport) return Response.json({ error: "pro_only" }, { status: 403 });
  const f = await getFundamentals(m.code, s);
  if (!f) return Response.json({ error: "not_found" }, { status: 404 });
  const t = createT(getMessages(locale));
  const csv = statementsCsv(limitStatements(f, limits.financialYears), (k) => t(`lines.${k}`), {
    income: t("stock.income"), balance: t("stock.balance"), cashflow: t("stock.cashflow"), annual: t("stock.annual"), quarterly: t("stock.quarterly"),
  });
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${m.code}-${s.replace(/[^A-Z0-9]/g, "")}-financials.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
