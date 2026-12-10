import { cookies } from "next/headers";
import { z } from "zod";
import { ask } from "@/lib/ai/ask";
import { SentenceGuard } from "@/lib/compliance";
import { limitsFor } from "@/lib/server/account";
import { clientIp, consumeAsk, consumeIp } from "@/lib/server/quota";
import { ensureUser } from "@/lib/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) })).min(1).max(40),
  dialect: z.enum(["fusha", "egyptian"]).default("egyptian"),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || parsed.data.messages.at(-1)?.role !== "user") return Response.json({ error: "bad_request" }, { status: 400 });
  const jar = await cookies();
  const locale = jar.get("locale")?.value === "en" ? "en" : "ar";
  // Evaluation runs (evals/ask-grounding) see tool output and skip the daily allowance.
  const evalToken = process.env.EVAL_TOKEN;
  const trace = !!evalToken && req.headers.get("x-eval-token") === evalToken;
  const user = await ensureUser();
  const { plan, limits } = await limitsFor(user);
  // Anonymous visitors also share a per-IP cap so clearing cookies doesn't reset the allowance.
  if (!trace && !user.email && !(await consumeIp(clientIp(req), limits.askPerDay * 3))) {
    return Response.json({ error: "quota_exceeded", limit: limits.askPerDay, plan }, { status: 429 });
  }
  const quota = trace ? { ok: true as const, remaining: limits.askPerDay, limit: limits.askPerDay } : await consumeAsk(user.id, limits.askPerDay);
  if (!quota.ok) return Response.json({ error: "quota_exceeded", limit: quota.limit, plan }, { status: 429 });

  const enc = new TextEncoder();
  const body = new ReadableStream({
    async start(controller) {
      const send = (o: unknown) => controller.enqueue(enc.encode(JSON.stringify(o) + "\n"));
      send({ type: "quota", remaining: quota.remaining });
      // Nothing reaches the reader before it passes the content rules, sentence by sentence.
      const guard = new SentenceGuard(locale === "ar" ? "حُذفت عبارة لا تتوافق مع سياسة المحتوى." : "A phrase that breaks the content policy was removed.");
      const release = (text: string) => { if (text) send({ type: "text", delta: text }); };
      try {
        for await (const ev of ask(parsed.data.messages, parsed.data.dialect, locale)) {
          if (ev.type === "text") release(guard.push(ev.delta));
          else if (ev.type === "tool_result") { if (trace) send(ev); }
          else {
            if (ev.type === "done" || ev.type === "error") release(guard.flush());
            send(ev);
          }
        }
      } catch (e) {
        console.error("[ask]", e);
        release(guard.flush());
        send({ type: "error", message: "internal" });
      }
      if (guard.removedCount) console.warn(`[ask] content guard removed ${guard.removedCount} sentence(s)`);
      controller.close();
    },
  });
  return new Response(body, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-cache" } });
}
