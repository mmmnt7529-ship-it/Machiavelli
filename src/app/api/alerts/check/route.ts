import { z } from "zod";
import { evaluate, type Rule } from "@/lib/alerts";
import { limitsFor } from "@/lib/server/account";
import { currentUser } from "@/lib/server/session";

export const dynamic = "force-dynamic";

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
  // Only the alert kinds and count the plan allows are evaluated (oldest first).
  const { limits } = await limitsFor(await currentUser());
  const allowed = p.data.rules
    .filter((r) => limits.alertKinds.includes(r.kind))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(0, limits.alerts ?? undefined);
  return Response.json(await evaluate(allowed as Rule[]));
}
