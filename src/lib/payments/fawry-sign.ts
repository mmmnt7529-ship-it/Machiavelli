/** FawryPay signatures (pure; unit-tested). */
import { createHash, timingSafeEqual } from "node:crypto";

export const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");
export const money = (n: number) => n.toFixed(2);

export interface FawryConfig { merchantCode: string; secureKey: string; base: string }

/** Signature of a "Pay at Fawry" charge request. */
export function chargeSignature(c: FawryConfig, refNum: string, profileId: string, method: string, amount: number) {
  return sha256(c.merchantCode + refNum + profileId + method + money(amount) + c.secureKey);
}

/** Signature of a hosted-checkout (card) init request. */
export function checkoutSignature(c: FawryConfig, refNum: string, profileId: string, returnUrl: string, item: string, qty: number, price: number) {
  return sha256(c.merchantCode + refNum + profileId + returnUrl + item + qty + money(price) + c.secureKey);
}

export interface FawryNotification {
  requestId?: string;
  fawryRefNumber: string;
  merchantRefNumber: string;
  paymentAmount: number;
  orderAmount: number;
  orderStatus: string;
  paymentMethod: string;
  paymentRefrenceNumber?: string; // sic: Fawry's spelling
  messageSignature: string;
}

/** Verifies the signature of a server notification (V2). */
export function verifyNotification(c: FawryConfig, n: FawryNotification): boolean {
  const expected = sha256(
    String(n.fawryRefNumber) + n.merchantRefNumber + money(Number(n.paymentAmount)) + money(Number(n.orderAmount)) +
    n.orderStatus + n.paymentMethod + (n.paymentRefrenceNumber ?? "") + c.secureKey,
  );
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(String(n.messageSignature ?? ""), "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

