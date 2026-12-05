import { submitProof } from "@/lib/server/payments";
import { currentUser } from "@/lib/server/session";
import { paymentError, publicRequest } from "../../../_shared";

export const dynamic = "force-dynamic";

/** multipart/form-data: senderNumber, transactionId, receipt (optional image). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await currentUser();
  if (!user) return Response.json({ error: "not_found" }, { status: 404 });
  const form = await req.formData().catch(() => null);
  if (!form) return Response.json({ error: "bad_request" }, { status: 400 });
  const receipt = form.get("receipt");
  if (receipt instanceof File && receipt.size > 5 * 1024 * 1024) return Response.json({ error: "receipt_too_large" }, { status: 413 });
  try {
    const r = await submitProof(user.id, id, {
      senderNumber: String(form.get("senderNumber") ?? ""),
      transactionId: String(form.get("transactionId") ?? ""),
      receipt: receipt instanceof File && receipt.size > 0 ? Buffer.from(await receipt.arrayBuffer()) : null,
    });
    return Response.json({ request: publicRequest(r) });
  } catch (e) {
    return paymentError(e);
  }
}
