import { z } from "zod";
import { createCardCheckout, createPayAtFawry, fawryConfig } from "@/lib/server/fawry";
import { getRequest, setGatewayRef } from "@/lib/server/payments";
import { currentUser } from "@/lib/server/session";
import { appOrigin } from "@/lib/server/urls";

export const dynamic = "force-dynamic";

/** Starts a Fawry payment for a request: a reference code ("code") or the hosted card page ("card"). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = fawryConfig();
  if (!c) return Response.json({ error: "method_unavailable" }, { status: 503 });
  const user = await currentUser();
  const r = await getRequest(id);
  if (!user?.email || !r || r.user_id !== user.id || r.method !== "fawry") return Response.json({ error: "not_found" }, { status: 404 });
  if (r.status !== "awaiting_payment") return Response.json({ error: "not_awaiting" }, { status: 409 });
  const p = z.object({ mode: z.enum(["code", "card"]) }).safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: "bad_request" }, { status: 400 });
  try {
    if (p.data.mode === "code") {
      const code = r.gateway_ref ?? (await createPayAtFawry(c, r, user.email));
      if (!r.gateway_ref) await setGatewayRef(r.id, code);
      return Response.json({ code });
    }
    const url = await createCardCheckout(c, r, user.email, `${appOrigin(req)}/subscribe?request=${r.id}`);
    return Response.json({ url });
  } catch (e) {
    console.error("[fawry]", (e as Error).message);
    return Response.json({ error: "gateway_failed" }, { status: 502 });
  }
}
