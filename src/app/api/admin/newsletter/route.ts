import { z } from "zod";
import { requireAdmin } from "@/lib/server/session";
import { autoRun, importList, issueHtml, listIssues, NewsletterError, sendIssue, sendTest, startIssue, stats } from "@/lib/server/newsletter";
import { aiEnabled } from "@/lib/ai/client";
import { mailConfigured } from "@/lib/server/mail";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!(await requireAdmin(req))) return Response.json({ error: "forbidden" }, { status: 403 });
  const preview = new URL(req.url).searchParams.get("preview");
  if (preview) {
    const html = await issueHtml(preview);
    return html
      ? new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": "script-src 'none'" } })
      : new Response("not found", { status: 404 });
  }
  const [s, issues] = await Promise.all([stats(), listIssues()]);
  return Response.json({ stats: s, issues, aiReady: aiEnabled(), mailReady: mailConfigured(), auto: process.env.NEWSLETTER_AUTO ?? "off" },
    { headers: { "Cache-Control": "no-store" } });
}

const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("generate"), kind: z.enum(["weekly", "daily", "special"]), focus: z.string().max(500).optional() }),
  z.object({ action: z.literal("test"), id: z.string().uuid(), to: z.string().max(254) }),
  z.object({ action: z.literal("send"), id: z.string().uuid() }),
  // The owner confirms these people asked to hear from the site; each still has to confirm by email.
  z.object({ action: z.literal("import"), emails: z.string().max(500_000), consentConfirmed: z.literal(true) }),
  z.object({ action: z.literal("auto") }),
]);

export async function POST(req: Request) {
  const admin = await requireAdmin(req);
  if (!admin) return Response.json({ error: "forbidden" }, { status: 403 });
  const p = Action.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: "bad_request" }, { status: 400 });
  const a = p.data;
  try {
    switch (a.action) {
      case "generate": return Response.json({ id: await startIssue(a.kind, a.focus?.trim() || null, admin.by) });
      case "test": await sendTest(a.id, a.to); return Response.json({ ok: true });
      case "send": return Response.json(await sendIssue(a.id));
      case "import": return Response.json(await importList(a.emails));
      case "auto": return Response.json(await autoRun());
    }
  } catch (e) {
    if (e instanceof NewsletterError) return Response.json({ error: e.code }, { status: e.status });
    console.error("[newsletter] admin", e);
    return Response.json({ error: "internal" }, { status: 500 });
  }
}
