import { z } from "zod";
import { requireAdmin } from "@/lib/server/session";
import { domainOf, listLogos, refreshLogo, refreshMissing, refreshStale, removeManual, saveManual, setWebsite, validKey } from "@/lib/logos/store";

export const dynamic = "force-dynamic";

const forbidden = () => Response.json({ error: "forbidden" }, { status: 403 });

export async function GET(req: Request) {
  if (!(await requireAdmin(req))) return forbidden();
  return Response.json({
    rows: await listLogos(),
    services: { logoDev: !!process.env.LOGO_DEV_TOKEN, brandfetch: !!process.env.BRANDFETCH_CLIENT_ID, provider: process.env.MARKET_DATA_PROVIDER ?? "mock" },
  });
}

const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("refetch"), market: z.string(), symbol: z.string() }),
  z.object({ action: z.literal("refetch_missing") }),
  z.object({ action: z.literal("refresh_stale") }),
  z.object({ action: z.literal("remove_manual"), market: z.string(), symbol: z.string() }),
  z.object({ action: z.literal("website"), market: z.string(), symbol: z.string(), website: z.string().max(200).nullable() }),
]);

/** multipart/form-data (market, symbol, file) uploads a logo; JSON runs one of the actions above. */
export async function POST(req: Request) {
  if (!(await requireAdmin(req))) return forbidden();

  if ((req.headers.get("content-type") ?? "").startsWith("multipart/form-data")) {
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    const key = validKey(String(form?.get("market") ?? ""), String(form?.get("symbol") ?? ""));
    if (!key || !(file instanceof File)) return Response.json({ error: "bad_request" }, { status: 400 });
    if (file.size > 2 * 1024 * 1024) return Response.json({ error: "too_large" }, { status: 413 });
    try {
      await saveManual(key.market, key.symbol, Buffer.from(await file.arrayBuffer()));
    } catch (e) {
      const code = (e as Error).message === "too_large" ? "too_large" : "bad_type";
      return Response.json({ error: code }, { status: code === "too_large" ? 413 : 415 });
    }
    return Response.json({ ok: true });
  }

  const p = Action.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: "bad_request" }, { status: 400 });
  const a = p.data;
  if (a.action === "refetch_missing") return Response.json(await refreshMissing());
  if (a.action === "refresh_stale") return Response.json(await refreshStale());
  const key = validKey(a.market, a.symbol);
  if (!key) return Response.json({ error: "unknown_security" }, { status: 404 });
  if (a.action === "refetch") return Response.json({ found: await refreshLogo(key.market, key.symbol) });
  if (a.action === "remove_manual") { await removeManual(key.market, key.symbol); return Response.json({ ok: true }); }
  const site = a.website?.trim() ? domainOf(a.website) : null;
  if (a.website?.trim() && !site) return Response.json({ error: "bad_website" }, { status: 400 });
  await setWebsite(key.market, key.symbol, site);
  return Response.json({ ok: true, website: site });
}
