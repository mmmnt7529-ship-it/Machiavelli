import { z } from "zod";
import { evaluate, type Rule } from "@/lib/alerts";

const Body = z.object({
  rules: z.array(z.object({
    id: z.string().max(64), market: z.enum(["EGX", "TASI", "ADX", "DFM", "QSE", "BK", "BHB", "MSX"]), symbol: z.string().max(12),
    kind: z.enum(["price_above", "price_below", "change_pct", "unusual_volume", "sma_cross", "disclosure"]),
    value: z.number().optional(), createdAt: z.string().max(40),
  })).max(100),
});

export async function POST(req: Request) {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: "bad_request" }, { status: 400 });
  return Response.json(await evaluate(p.data.rules as Rule[]));
}
