import { test } from "node:test";
import assert from "node:assert/strict";
import { addPeriod, newReference, normalizeTxn, normalizeWallet } from "../src/lib/payments/normalize";
import { chargeSignature, sha256, verifyNotification, type FawryNotification } from "../src/lib/payments/fawry-sign";
import { DEFAULT_LIMITS, DEFAULT_PRICES } from "../src/lib/plans";

test("wallet numbers: Egyptian mobile formats, Arabic digits, country code", () => {
  assert.equal(normalizeWallet("01029229932"), "01029229932");
  assert.equal(normalizeWallet("٠١٠ ٢٩٢٢ ٩٩٣٢"), "01029229932");
  assert.equal(normalizeWallet("+20 127 074 0912"), "01270740912");
  assert.equal(normalizeWallet("0020-1207007511"), "01207007511");
  assert.equal(normalizeWallet("01529229932"), "01529229932");
  assert.equal(normalizeWallet("01329229932"), null, "013 is not a mobile prefix");
  assert.equal(normalizeWallet("0102922993"), null, "too short");
  assert.equal(normalizeWallet("abc"), null);
});

test("transaction ids compare without spaces, dashes or case", () => {
  assert.equal(normalizeTxn("tx 9988-7766"), "TX99887766");
  assert.equal(normalizeTxn("٤٥٦٧٨٩١٢٣"), "456789123");
  assert.equal(normalizeTxn("12345"), null, "too short");
  assert.equal(normalizeTxn("abc$1234567"), null);
});

test("references look like MB-4821", () => {
  for (let i = 0; i < 200; i++) assert.match(newReference(), /^MB-[1-9]\d{3}$/);
  assert.match(newReference(6), /^MB-[1-9]\d{5}$/);
});

test("periods add a calendar month or year", () => {
  assert.equal(addPeriod(new Date("2026-12-05T10:00:00Z"), "monthly").toISOString(), "2027-01-05T10:00:00.000Z");
  assert.equal(addPeriod(new Date("2026-12-05T10:00:00Z"), "yearly").toISOString(), "2027-12-05T10:00:00.000Z");
});

test("plan defaults match the spec", () => {
  assert.deepEqual(DEFAULT_PRICES, { monthly: 99, yearly: 535, duoYearly: 750, currency: "EGP" });
  assert.equal(DEFAULT_LIMITS.free.askPerDay, 5);
  assert.equal(DEFAULT_LIMITS.pro.askPerDay, 200);
  assert.equal(DEFAULT_LIMITS.free.indicators, 3);
  assert.equal(DEFAULT_LIMITS.free.watchlists, 1);
  assert.equal(DEFAULT_LIMITS.free.watchlistItems, 20);
  assert.equal(DEFAULT_LIMITS.free.alerts, 3);
  assert.equal(DEFAULT_LIMITS.free.financialYears, 2);
  assert.equal(DEFAULT_LIMITS.pro.financialYears, 10);
  assert.equal(DEFAULT_LIMITS.free.portfolio, false);
  assert.equal(DEFAULT_LIMITS.pro.ads, false);
});

const cfg = { merchantCode: "MERCH", secureKey: "SECRET", base: "https://example.test" };

test("Fawry charge signature covers code, ref, profile, method, amount (2dp) and key", () => {
  assert.equal(chargeSignature(cfg, "MB-1234", "user-1", "PAYATFAWRY", 99), sha256("MERCHMB-1234user-1PAYATFAWRY99.00SECRET"));
});

test("Fawry notification signature: accepts genuine, rejects tampered", () => {
  const n: FawryNotification = {
    fawryRefNumber: "9990001", merchantRefNumber: "MB-1234", paymentAmount: 99, orderAmount: 99,
    orderStatus: "PAID", paymentMethod: "PAYATFAWRY", paymentRefrenceNumber: "", messageSignature: "",
  };
  n.messageSignature = sha256("9990001MB-123499.0099.00PAIDPAYATFAWRYSECRET");
  assert.equal(verifyNotification(cfg, n), true);
  assert.equal(verifyNotification(cfg, { ...n, paymentAmount: 1 }), false);
  assert.equal(verifyNotification(cfg, { ...n, merchantRefNumber: "MB-9999" }), false);
  assert.equal(verifyNotification({ ...cfg, secureKey: "OTHER" }, n), false);
  assert.equal(verifyNotification(cfg, { ...n, messageSignature: "zz" }), false);
});
