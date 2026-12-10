import { z } from "zod";
import { NewsletterError, subscribe } from "@/lib/server/newsletter";

export const dynamic = "force-dynamic";

const Body = z.object({
  email: z.string().max(254),
  name: z.string().max(80).optional(),
  /** The consent box must be ticked: nobody is added without it. */
  consent: z.literal(true),
  /** Honeypot: real people leave it empty. */
  website: z.string().max(0).optional(),
});

export async function POST(req: Request) {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: "bad_request" }, { status: 400 });
  try {
    return Response.json({ result: await subscribe(p.data.email, p.data.name ?? null) });
  } catch (e) {
    if (e instanceof NewsletterError) return Response.json({ error: e.code }, { status: e.status });
    console.error("[newsletter] subscribe", e);
    return Response.json({ error: "internal" }, { status: 500 });
  }
}
