import { PaymentError } from "@/lib/server/payments";

export function paymentError(e: unknown): Response {
  if (e instanceof PaymentError) return Response.json({ error: e.code }, { status: e.status });
  console.error("[payments]", e);
  return Response.json({ error: "internal" }, { status: 500 });
}

/** The public shape of a request (no internal paths). */
export function publicRequest(r: {
  id: string; reference: string; period: string; amount: number; currency: string; method: string; status: string;
  bundle: string; friend_email: string | null;
  reject_reason: string | null; gateway_ref: string | null; sender_number: string | null; transaction_id: string | null;
  receipt_path: string | null; created_at: string; updated_at: string;
}) {
  return {
    id: r.id, reference: r.reference, period: r.period, amount: r.amount, currency: r.currency, method: r.method,
    bundle: r.bundle, friendEmail: r.friend_email,
    status: r.status, rejectReason: r.reject_reason, gatewayRef: r.gateway_ref, senderNumber: r.sender_number,
    transactionId: r.transaction_id, hasReceipt: !!r.receipt_path, createdAt: r.created_at, updatedAt: r.updated_at,
  };
}
