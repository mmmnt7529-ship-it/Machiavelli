import { cookies } from "next/headers";
import { z } from "zod";
import { ask } from "@/lib/ai/ask";
import { consume } from "@/lib/ai/quota";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) })).min(1).max(40),
  dialect: z.enum(["fusha", "egyptian"]).default("fusha"),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || parsed.data.messages.at(-1)?.role !== "user") return Response.json({ error: "bad_request" }, { status: 400 });
  const jar = await cookies();
  const locale = jar.get("locale")?.value === "en" ? "en" : "ar";
  let uid = jar.get("mb_uid")?.value;
  if (!uid) {
    uid = crypto.randomUUID();
    jar.set("mb_uid", uid, { httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365, path: "/" });
  }
  const quota = await consume(uid, "free");
  if (!quota.ok) return Response.json({ error: "quota_exceeded", limit: quota.limit }, { status: 429 });

  const enc = new TextEncoder();
  const body = new ReadableStream({
    async start(controller) {
      const send = (o: unknown) => controller.enqueue(enc.encode(JSON.stringify(o) + "\n"));
      send({ type: "quota", remaining: quota.remaining });
      try {
        for await (const ev of ask(parsed.data.messages, parsed.data.dialect, locale)) send(ev);
      } catch (e) {
        console.error("[ask]", e);
        send({ type: "error", message: "internal" });
      }
      controller.close();
    },
  });
  return new Response(body, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-cache" } });
}
