import { unsubscribe } from "@/lib/server/newsletter";

export const dynamic = "force-dynamic";

/**
 * One-click unsubscribe (RFC 8058): mail apps POST here from the
 * List-Unsubscribe header; the unsubscribe page's button posts here too.
 */
export async function POST(req: Request) {
  const url = new URL(req.url);
  let token = url.searchParams.get("t") ?? "";
  if (!token) {
    const body = await req.json().catch(() => null) as { t?: string } | null;
    token = body?.t ?? "";
  }
  const ok = await unsubscribe(token);
  return ok ? Response.json({ ok: true }) : Response.json({ error: "not_found" }, { status: 404 });
}
