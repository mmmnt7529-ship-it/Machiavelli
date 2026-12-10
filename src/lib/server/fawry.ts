import "server-only";
import type { PaymentRequest } from "./payments";

/**
 * FawryPay (merchant account). Two ways to pay:
 *  - "PAYATFAWRY": Fawry returns a reference number the customer pays at any
 *    Fawry outlet or in the Fawry / bank apps.
 *  - "CARD": FawryPay's hosted checkout page; the customer comes back to
 *    /subscribe?request=<id> and the result is read from Fawry's status API.
 *
 * The webhook (server notification V2) and the status API are the only things
 * that activate Pro; the browser redirect never does.
 *
 * Written from FawryPay's published API; not yet run against a merchant
 * account (see TODO.md). Staging: https://atfawry.fawrystaging.com
 */

import { chargeSignature, checkoutSignature, money, sha256, type FawryConfig } from "../payments/fawry-sign";
export { verifyNotification, type FawryConfig, type FawryNotification } from "../payments/fawry-sign";

export function fawryConfig(): FawryConfig | null {
  const merchantCode = process.env.FAWRY_MERCHANT_CODE;
  const secureKey = process.env.FAWRY_SECURE_KEY;
  if (!merchantCode || !secureKey) return null;
  return { merchantCode, secureKey, base: (process.env.FAWRY_BASE_URL ?? "https://atfawry.fawrystaging.com").replace(/\/$/, "") };
}

const itemId = (r: Pick<PaymentRequest, "period" | "bundle">) => `pro-${r.bundle === "duo" ? "duo-" : ""}${r.period}`;

/** Creates a Fawry reference number valid for 48 hours. */
export async function createPayAtFawry(c: FawryConfig, r: PaymentRequest, email: string): Promise<string> {
  const body = {
    merchantCode: c.merchantCode,
    merchantRefNum: r.reference,
    customerProfileId: r.user_id,
    customerEmail: email,
    paymentMethod: "PAYATFAWRY",
    amount: money(r.amount),
    currencyCode: r.currency,
    language: "ar-eg",
    description: `Machiavelli Pro (${r.bundle === "duo" ? "duo, " : ""}${r.period})`,
    paymentExpiry: Date.now() + 48 * 3600_000,
    chargeItems: [{ itemId: itemId(r), description: `Machiavelli Pro ${r.bundle === "duo" ? "duo " : ""}${r.period}`, price: money(r.amount), quantity: 1 }],
    signature: chargeSignature(c, r.reference, r.user_id, "PAYATFAWRY", r.amount),
  };
  const res = await fetch(`${c.base}/ECommerceWeb/Fawry/payments/charge`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000),
  });
  const j = (await res.json().catch(() => ({}))) as { statusCode?: number; referenceNumber?: string; statusDescription?: string };
  if (!res.ok || j.statusCode !== 200 || !j.referenceNumber) throw new Error(`fawry charge: ${j.statusCode} ${j.statusDescription ?? res.status}`);
  return String(j.referenceNumber);
}

/** Returns the URL of FawryPay's hosted card page for this request. */
export async function createCardCheckout(c: FawryConfig, r: PaymentRequest, email: string, returnUrl: string): Promise<string> {
  const item = itemId(r);
  const body = {
    merchantCode: c.merchantCode,
    merchantRefNum: r.reference,
    customerProfileId: r.user_id,
    customerEmail: email,
    language: "ar-eg",
    paymentMethod: "CARD",
    chargeItems: [{ itemId: item, description: `Machiavelli Pro ${r.bundle === "duo" ? "duo " : ""}${r.period}`, price: money(r.amount), quantity: 1 }],
    returnUrl,
    authCaptureModePayment: false,
    signature: checkoutSignature(c, r.reference, r.user_id, returnUrl, item, 1, r.amount),
  };
  const res = await fetch(`${c.base}/fawrypay-api/api/payments/init`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000),
  });
  const text = (await res.text()).trim();
  const url = text.startsWith("{") ? (JSON.parse(text) as { url?: string }).url : text.replace(/^"|"$/g, "");
  if (!res.ok || !url || !/^https:\/\//.test(url)) throw new Error(`fawry init: ${res.status}`);
  return url;
}

/** Asks Fawry for the authoritative state of an order. */
export async function fetchStatus(c: FawryConfig, reference: string): Promise<{ status: string; amount: number; fawryRef: string | null }> {
  const q = new URLSearchParams({ merchantCode: c.merchantCode, merchantRefNumber: reference, signature: sha256(c.merchantCode + reference + c.secureKey) });
  const res = await fetch(`${c.base}/ECommerceWeb/Fawry/payments/status/v2?${q}`, { signal: AbortSignal.timeout(15_000), cache: "no-store" });
  const j = (await res.json().catch(() => ({}))) as { orderStatus?: string; paymentAmount?: number; orderAmount?: number; fawryRefNumber?: string | number };
  return { status: String(j.orderStatus ?? "UNKNOWN"), amount: Number(j.paymentAmount ?? j.orderAmount ?? 0), fawryRef: j.fawryRefNumber != null ? String(j.fawryRefNumber) : null };
}
