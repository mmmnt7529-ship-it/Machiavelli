import { getBus, lastUpdates } from "@/lib/live/bus";
import { nextRun } from "@/lib/live/schedule";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Server-Sent Events: pushes market:{code}:updated to the browser. */
export async function GET(req: Request) {
  const bus = await getBus();
  const enc = new TextEncoder();
  let unsub: (() => void) | null = null;
  let hb: ReturnType<typeof setInterval> | null = null;
  const stream = new ReadableStream({
    start(controller) {
      const send = (event: string, data: unknown) => {
        try {
          controller.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          /* closed */
        }
      };
      controller.enqueue(enc.encode(`retry: 10000\n\n`));
      send("hello", { nextRun: new Date(nextRun()).toISOString(), last: [...lastUpdates().values()] });
      unsub = bus.subscribe((u) => send("market", { ...u, nextRun: new Date(nextRun()).toISOString() }));
      hb = setInterval(() => controller.enqueue(enc.encode(`: hb\n\n`)), 25_000);
      req.signal.addEventListener("abort", () => {
        unsub?.();
        if (hb) clearInterval(hb);
        try { controller.close(); } catch { /* already closed */ }
      });
    },
    cancel() {
      unsub?.();
      if (hb) clearInterval(hb);
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
