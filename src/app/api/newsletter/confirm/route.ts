import { z } from "zod";
import { confirm } from "@/lib/server/newsletter";

export const dynamic = "force-dynamic";

/** POST only (from the confirm page's button): mail scanners open links and would confirm on their own. */
export async function POST(req: Request) {
  const p = z.object({ token: z.string().min(20).max(100) }).safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: "invalid" }, { status: 400 });
  return (await confirm(p.data.token)) ? Response.json({ ok: true }) : Response.json({ error: "expired" }, { status: 410 });
}
