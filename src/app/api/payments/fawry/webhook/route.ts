import { fawryConfig, verifyNotification, type FawryNotification } from "@/lib/server/fawry";
import { confirmFawry } from "@/lib/server/payments";

export const dynamic = "force-dynamic";

/**
 * FawryPay server notification (V2). Set this URL in the Fawry merchant portal:
 *   https://<domain>/api/payments/fawry/webhook
 * The signature is checked, then the order state is re-read from Fawry's
 * status API before anything is activated.
 */
export async function POST(req: Request) {
  const c = fawryConfig();
  if (!c) return Response.json({ error: "not_configured" }, { status: 503 });
  const n = (await req.json().catch(() => null)) as FawryNotification | null;
  if (!n?.merchantRefNumber || !verifyNotification(c, n)) return Response.json({ error: "bad_signature" }, { status: 401 });
  if (n.orderStatus === "PAID") await confirmFawry(n.merchantRefNumber);
  return Response.json({ ok: true });
}
