import { NextResponse } from "next/server";
import { getQuote } from "@/lib/data/repo";
import { getMarket } from "@/lib/markets/calendar";
import { findSecurity, INDICES } from "@/lib/data/universe";

export const dynamic = "force-dynamic";

/** Batch quotes: ?items=EGX:COMI,TASI:1120 (max 50). */
export async function GET(req: Request) {
  const items = (new URL(req.url).searchParams.get("items") ?? "").split(",").filter(Boolean).slice(0, 50);
  const out = await Promise.all(
    items.map(async (it) => {
      const [m, s] = it.split(":");
      const market = getMarket(m ?? "");
      if (!market || !s) return null;
      const sec = findSecurity(market.code, s);
      const idx = INDICES.find((i) => i.code === s.toUpperCase());
      const q = await getQuote(market.code, s.toUpperCase());
      if (!q) return null;
      return { ...q, nameAr: sec?.nameAr ?? idx?.nameAr ?? s, nameEn: sec?.nameEn ?? idx?.nameEn ?? s, sector: sec?.sector ?? null, priceUnit: market.priceUnit };
    }),
  );
  return NextResponse.json(out.filter(Boolean));
}
