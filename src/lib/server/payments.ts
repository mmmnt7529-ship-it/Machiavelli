import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { appDb, isUniqueViolation } from "./appdb";
import { mailHtml, sendMail } from "./mail";
import { notifyOwner } from "./notify";
import { getPaymentSettings, getPrices } from "./settings";
import { appOrigin } from "./urls";

/**
 * Subscriptions and payments.
 *
 * Manual wallets (Vodafone Cash, Orange Cash): the user creates a request,
 * gets a reference and the exact amount, sends the money, then submits the
 * sender number and transaction id. The owner is alerted at once and approves
 * or rejects from /admin/payments. Approval activates Pro immediately.
 *
 * Fawry (gateway): see fawry.ts; its webhook marks the request paid, which
 * activates Pro the same way.
 */

import type { Period } from "../payments/normalize";
import type { Bundle } from "../plans";
export type { Period, Bundle };
export type RequestStatus = "awaiting_payment" | "pending_review" | "approved" | "rejected" | "paid" | "expired";

export interface PaymentMethod {
  id: string; name_ar: string; name_en: string; kind: "gateway" | "manual_wallet";
  numbers: string[]; status: "available" | "soon" | "disabled"; sort_order: number;
}

export interface PaymentRequest {
  id: string; reference: string; user_id: string; contact_email: string | null;
  plan: "pro"; period: Period; amount: number; currency: string; method: string;
  /** "duo": the payer and friend_email both get the period. */
  bundle: Bundle; friend_email: string | null;
  sender_number: string | null; transaction_id: string | null; receipt_path: string | null; gateway_ref: string | null;
  status: RequestStatus; reject_reason: string | null; reviewed_by: string | null; reviewed_at: string | null;
  created_at: string; updated_at: string;
}

export class PaymentError extends Error {
  constructor(public code: string, public status = 400) { super(code); }
}

const COLS = `id, reference, user_id, contact_email, plan, period, amount::float8 AS amount, currency, method, bundle, friend_email, sender_number,
  transaction_id, receipt_path, gateway_ref, status, reject_reason, reviewed_by, to_char(reviewed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS reviewed_at, to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS created_at, to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS updated_at`;

export const RECEIPTS_DIR = process.env.RECEIPTS_DIR ?? path.join(process.cwd(), ".data", "receipts");

export { addPeriod, newReference, normalizeTxn, normalizeWallet } from "../payments/normalize";
import { newReference, normalizeEmail, normalizeTxn, normalizeWallet } from "../payments/normalize";

// ── Reads ──────────────────────────────────────────────────────────────────

export async function listMethods(): Promise<PaymentMethod[]> {
  const db = await appDb();
  return (await db.query<PaymentMethod>(`SELECT id, name_ar, name_en, kind, numbers, status, sort_order FROM payment_methods ORDER BY sort_order`)).rows;
}

export async function getRequest(id: string): Promise<PaymentRequest | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = await appDb();
  return (await db.query<PaymentRequest>(`SELECT ${COLS} FROM payment_requests WHERE id = $1`, [id])).rows[0] ?? null;
}

export async function userRequests(userId: string): Promise<PaymentRequest[]> {
  const db = await appDb();
  return (await db.query<PaymentRequest>(`SELECT ${COLS} FROM payment_requests WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`, [userId])).rows;
}

export async function adminRequests(status: RequestStatus | "all"): Promise<(PaymentRequest & { email: string | null })[]> {
  const db = await appDb();
  const where = status === "all" ? "" : "WHERE status = $1";
  return (await db.query<PaymentRequest & { email: string | null }>(
    `SELECT r.*, u.email FROM (SELECT ${COLS} FROM payment_requests ${where}) r JOIN users u ON u.id = r.user_id
      ORDER BY (r.status = 'pending_review') DESC, r.created_at DESC LIMIT 200`,
    status === "all" ? [] : [status])).rows;
}

// ── Creating and paying ────────────────────────────────────────────────────

/**
 * Opens a request for a plan period with a method. Re-uses the user's open
 * request for the same period and method, so reloading doesn't pile them up.
 */
export async function createRequest(
  user: { id: string; email: string | null }, period: Period, methodId: string,
  opts: { bundle?: Bundle; friendEmail?: string | null } = {},
): Promise<PaymentRequest> {
  const db = await appDb();
  const bundle: Bundle = opts.bundle ?? "single";
  let friend: string | null = null;
  if (bundle === "duo") {
    // The duo offer is a yearly offer for exactly two different people.
    if (period !== "yearly") throw new PaymentError("duo_yearly_only");
    friend = normalizeEmail(opts.friendEmail ?? "");
    if (!friend) throw new PaymentError("bad_friend_email");
    if (friend === user.email?.toLowerCase()) throw new PaymentError("friend_is_you");
  }
  const method = (await listMethods()).find((m) => m.id === methodId);
  if (!method || method.status !== "available") throw new PaymentError("method_unavailable");
  if (method.kind === "manual_wallet" && method.numbers.length === 0) throw new PaymentError("method_unavailable");

  const open = (await db.query<PaymentRequest>(
    `SELECT ${COLS} FROM payment_requests WHERE user_id = $1 AND period = $2 AND method = $3 AND status = 'awaiting_payment'
      AND bundle = $4 AND friend_email IS NOT DISTINCT FROM $5
      AND created_at > now() - interval '7 days' ORDER BY created_at DESC LIMIT 1`, [user.id, period, methodId, bundle, friend])).rows[0];
  const prices = await getPrices();
  const amount = bundle === "duo" ? prices.duoYearly : period === "yearly" ? prices.yearly : prices.monthly;
  if (open && open.amount === amount) return open;

  for (let attempt = 0; attempt < 12; attempt++) {
    const reference = newReference(attempt < 6 ? 4 : 6);
    try {
      return (await db.query<PaymentRequest>(
        `INSERT INTO payment_requests (reference, user_id, contact_email, plan, period, amount, currency, method, bundle, friend_email)
         VALUES ($1, $2, $3, 'pro', $4, $5, $6, $7, $8, $9) RETURNING ${COLS}`,
        [reference, user.id, user.email, period, amount, prices.currency, methodId, bundle, friend])).rows[0]!;
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
    }
  }
  throw new PaymentError("try_again", 503);
}

/** Saves an uploaded receipt privately (never under public/), re-encoded so only image data is kept. */
async function saveReceipt(requestId: string, bytes: Buffer): Promise<string> {
  if (bytes.length > 5 * 1024 * 1024) throw new PaymentError("receipt_too_large", 413);
  const sharp = (await import("sharp")).default;
  let out: Buffer;
  try {
    out = await sharp(bytes, { limitInputPixels: 8000 * 8000 }).rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
  } catch {
    throw new PaymentError("receipt_bad_type", 415);
  }
  await mkdir(/*turbopackIgnore: true*/ RECEIPTS_DIR, { recursive: true });
  const name = `${requestId}.webp`;
  await writeFile(path.join(/*turbopackIgnore: true*/ RECEIPTS_DIR, name), out);
  return name;
}

export async function readReceipt(name: string): Promise<Buffer | null> {
  if (!/^[0-9a-f-]{36}\.webp$/i.test(name)) return null;
  return readFile(path.join(/*turbopackIgnore: true*/ RECEIPTS_DIR, name)).catch(() => null);
}

/** The payer's proof for a manual transfer. Moves the request to review and alerts the owner. */
export async function submitProof(
  userId: string, requestId: string,
  input: { senderNumber: string; transactionId: string; receipt?: Buffer | null },
): Promise<PaymentRequest> {
  const req = await getRequest(requestId);
  if (!req || req.user_id !== userId) throw new PaymentError("not_found", 404);
  if (req.status !== "awaiting_payment") throw new PaymentError("not_awaiting", 409);
  const methods = await listMethods();
  if (methods.find((m) => m.id === req.method)?.kind !== "manual_wallet") throw new PaymentError("not_manual");
  const sender = normalizeWallet(input.senderNumber);
  if (!sender) throw new PaymentError("bad_sender");
  const txn = normalizeTxn(input.transactionId);
  if (!txn) throw new PaymentError("bad_txn");

  const receiptPath = input.receipt?.length ? await saveReceipt(req.id, input.receipt) : null;
  const db = await appDb();
  let updated: PaymentRequest | undefined;
  try {
    updated = (await db.query<PaymentRequest>(
      `UPDATE payment_requests SET sender_number = $2, transaction_id = $3, receipt_path = COALESCE($4, receipt_path),
         status = 'pending_review', updated_at = now()
       WHERE id = $1 AND status = 'awaiting_payment' RETURNING ${COLS}`,
      [req.id, sender, txn, receiptPath])).rows[0];
  } catch (e) {
    // payment_requests_txn_uq: the same transfer can never back two requests.
    if (isUniqueViolation(e)) throw new PaymentError("txn_used", 409);
    throw e;
  }
  if (!updated) throw new PaymentError("not_awaiting", 409);

  const method = methods.find((m) => m.id === req.method)!;
  await notifyOwner(`طلب دفع جديد للمراجعة ${updated.reference}`, [
    `المبلغ: ${updated.amount} ${updated.currency} (${updated.bundle === "duo" ? "عرض انت وصاحبك، سنة للاتنين" : updated.period === "yearly" ? "سنوي" : "شهري"})`,
    ...(updated.bundle === "duo" ? [`إيميل الصاحب: ${updated.friend_email}`] : []),
    `الطريقة: ${method.name_ar}`,
    `من رقم: ${sender}`,
    `رقم العملية: ${txn}`,
    `العميل: ${updated.contact_email ?? "—"}`,
    receiptPath ? "مرفق إيصال" : "بدون إيصال",
  ], `${appOrigin()}/admin/payments`);
  return updated;
}

// ── Review ─────────────────────────────────────────────────────────────────

const PERIOD_SQL = `CASE r.period WHEN 'yearly' THEN interval '1 year' ELSE interval '1 month' END`;

/**
 * Marks a request approved (manual) or paid (gateway) and extends the user's
 * Pro period, in one statement: a request can only ever activate once, and a
 * renewal before expiry stacks on top of the remaining time.
 */
async function activate(requestId: string, from: RequestStatus[], to: "approved" | "paid", by: string, gatewayRef?: string) {
  const db = await appDb();
  const { rows } = await db.query<{ user_id: string; email: string | null; ends_at: string; starts_at: string; reference: string; period: Period; bundle: Bundle; friend_email: string | null; request_id: string }>(
    `WITH r AS (
       UPDATE payment_requests SET status = $2, reviewed_by = $3, reviewed_at = now(), updated_at = now(),
              gateway_ref = COALESCE($5, gateway_ref)
        WHERE id = $1 AND status = ANY($4::text[])
        RETURNING id, user_id, period, reference, contact_email, bundle, friend_email
     ), u AS (
       UPDATE users SET plan = 'pro', plan_until = GREATEST(COALESCE(users.plan_until, now()), now()) + ${PERIOD_SQL}
         FROM r WHERE users.id = r.user_id
       RETURNING users.id, users.email, users.plan_until
     ), s AS (
       INSERT INTO subscriptions (user_id, plan, period, starts_at, ends_at, request_id)
       SELECT u.id, 'pro', r.period, u.plan_until - ${PERIOD_SQL}, u.plan_until, r.id FROM u, r
       RETURNING starts_at, ends_at
     )
     SELECT u.id AS user_id, COALESCE(u.email, r.contact_email) AS email, to_char(s.ends_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS ends_at, to_char(s.starts_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS starts_at, r.reference, r.period,
            r.bundle, r.friend_email, r.id AS request_id
       FROM u, r, s`,
    [requestId, to, by, from, gatewayRef ?? null]);
  const r = rows[0] ?? null;
  if (r?.bundle === "duo" && r.friend_email) await activateFriend(r.request_id, r.user_id, r.email, r.friend_email, r.period);
  return r;
}

/**
 * The second seat of a duo: the friend gets the same period on the account
 * that owns their email (created now if they never signed in; signing in
 * later with that email lands on it). Runs once per request: the unique
 * (user, request) subscription row makes a repeat a no-op.
 */
async function activateFriend(requestId: string, payerId: string, payerEmail: string | null, friendEmail: string, period: Period) {
  const db = await appDb();
  const { rows: [friend] } = await db.query<{ id: string }>(
    `INSERT INTO users (email) VALUES ($1) ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email RETURNING id`, [friendEmail]);
  if (!friend || friend.id === payerId) return;
  const PERIOD = period === "yearly" ? "interval '1 year'" : "interval '1 month'";
  const { rows: [sub] } = await db.query<{ ends_at: string }>(
    `WITH ins AS (
       INSERT INTO subscriptions (user_id, plan, period, starts_at, ends_at, request_id, gifted_by)
       SELECT id, 'pro', $3, GREATEST(COALESCE(plan_until, now()), now()), GREATEST(COALESCE(plan_until, now()), now()) + ${PERIOD}, $2, $4
         FROM users WHERE id = $1
       ON CONFLICT (user_id, request_id) WHERE request_id IS NOT NULL DO NOTHING
       RETURNING user_id, ends_at
     )
     UPDATE users SET plan = 'pro', plan_until = ins.ends_at FROM ins WHERE users.id = ins.user_id
     RETURNING to_char(ins.ends_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS ends_at`,
    [friend.id, requestId, period, payerId]);
  if (!sub) return;
  const who = payerEmail ?? "صاحبك";
  await tellUser(friend.id, friendEmail, {
    kind: "duo_gift",
    titleAr: "صاحبك اشتركلك في ميكافيلي برو 🎁", titleEn: "A friend got you Machiavelli Pro",
    bodyAr: `${who} اشترك في عرض «انت وصاحبك» واختارك انت. اشتراكك في ميكافيلي برو شغّال لحد ${fmtDate(sub.ends_at, "ar")}. ادخل بالإيميل ده (${friendEmail}) وكل حاجة هتلاقيها مفتوحة.`,
    bodyEn: `${payerEmail ?? "A friend"} took the "you and a friend" offer and picked you. Your Machiavelli Pro is active until ${fmtDate(sub.ends_at, "en")}. Sign in with ${friendEmail}.`,
    link: "/signin",
  });
}

const fmtDate = (iso: string, locale: "ar" | "en") =>
  new Intl.DateTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { dateStyle: "long", timeZone: "Africa/Cairo" }).format(new Date(iso));

async function tellUser(userId: string, email: string | null, n: {
  kind: string; titleAr: string; titleEn: string; bodyAr: string; bodyEn: string; link: string; dedupe?: string;
}) {
  const db = await appDb();
  await db.query(
    `INSERT INTO notifications (user_id, kind, title_ar, title_en, body_ar, body_en, link, dedupe_key)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (dedupe_key) DO NOTHING`,
    [userId, n.kind, n.titleAr, n.titleEn, n.bodyAr, n.bodyEn, n.link, n.dedupe ?? null]);
  if (email) {
    await sendMail({
      to: email, subject: n.titleAr,
      text: `${n.bodyAr}\n\n${n.bodyEn}\n\n${appOrigin()}${n.link}`,
      html: mailHtml([n.bodyAr, n.bodyEn], { label: "حسابي", href: `${appOrigin()}${n.link}` }),
    });
  }
}

export async function approveRequest(requestId: string, by: string) {
  const r = await activate(requestId, ["pending_review"], "approved", by);
  if (!r) throw new PaymentError("not_pending", 409);
  await tellUser(r.user_id, r.email, {
    kind: "payment_approved",
    titleAr: `مبروك! ميكافيلي برو اشتغل عندك (${r.reference})`, titleEn: `Machiavelli Pro is active (${r.reference})`,
    bodyAr: `وصلنا تحويلك وفعّلنا اشتراكك، نوّرتنا. الاشتراك شغّال لحد ${fmtDate(r.ends_at, "ar")}.${r.bundle === "duo" ? ` وصاحبك (${r.friend_email}) اتفعّل له كمان.` : ""}`,
    bodyEn: `We received your transfer and your subscription is active until ${fmtDate(r.ends_at, "en")}.`,
    link: "/account",
  });
  return r;
}

export async function rejectRequest(requestId: string, by: string, reason: string) {
  const db = await appDb();
  const { rows } = await db.query<{ user_id: string; reference: string; email: string | null }>(
    `UPDATE payment_requests r SET status = 'rejected', reject_reason = $3, reviewed_by = $2, reviewed_at = now(), updated_at = now()
       FROM users u WHERE r.id = $1 AND r.status = 'pending_review' AND u.id = r.user_id
     RETURNING r.user_id, r.reference, COALESCE(u.email, r.contact_email) AS email`,
    [requestId, by, reason]);
  const r = rows[0];
  if (!r) throw new PaymentError("not_pending", 409);
  await tellUser(r.user_id, r.email, {
    kind: "payment_rejected",
    titleAr: `معلش، ماقدرناش نأكد الدفع (${r.reference})`, titleEn: `We couldn't confirm your payment (${r.reference})`,
    bodyAr: `السبب: ${reason}. تقدر تبعت طلب جديد من صفحة الاشتراك، أو رد على الرسالة دي وهنساعدك.`,
    bodyEn: `Reason: ${reason}. You can send a new request from the subscribe page, or reply to this email.`,
    link: "/account",
  });
}

/** Gateway confirmation (Fawry webhook). Idempotent: a repeat notification changes nothing. */
export async function markPaid(requestId: string, gatewayRef: string) {
  const r = await activate(requestId, ["awaiting_payment", "expired"], "paid", "fawry", gatewayRef);
  if (!r) return null;
  await tellUser(r.user_id, r.email, {
    kind: "payment_paid",
    titleAr: `مبروك! ميكافيلي برو اشتغل عندك (${r.reference})`, titleEn: `Machiavelli Pro is active (${r.reference})`,
    bodyAr: `الدفع بفوري وصل واشتراكك شغّال لحد ${fmtDate(r.ends_at, "ar")}.${r.bundle === "duo" ? ` وصاحبك (${r.friend_email}) اتفعّل له كمان.` : ""}`,
    bodyEn: `Your Fawry payment went through; Pro is active until ${fmtDate(r.ends_at, "en")}.`,
    link: "/account",
  });
  await notifyOwner(`دفع فوري ${r.reference}`, [`تم التفعيل تلقائيًا حتى ${fmtDate(r.ends_at, "ar")}`]);
  return r;
}

// ── Daily housekeeping ─────────────────────────────────────────────────────

/** Expiry reminders (N days before, once per period) and closing stale unpaid requests. */
export async function dailyPayments(): Promise<{ reminded: number; expired: number }> {
  const db = await appDb();
  const { reminderDays } = await getPaymentSettings();
  const due = (await db.query<{ id: string; email: string | null; plan_until: string }>(
    `SELECT id, email, to_char(plan_until AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS plan_until FROM users
      WHERE plan = 'pro' AND plan_until > now() AND plan_until <= now() + make_interval(days => $1)`, [reminderDays])).rows;
  for (const u of due) {
    await tellUser(u.id, u.email, {
      kind: "expiry_reminder",
      titleAr: "اشتراكك في ميكافيلي برو قرّب يخلص", titleEn: "Your Machiavelli Pro subscription ends soon",
      bodyAr: `اشتراكك بيخلص يوم ${fmtDate(u.plan_until, "ar")}. جدّده من صفحة الاشتراك بنفس الطريقة، والمدة الجديدة بتتحسب بعد اللي فاضل. ولو عايز توفّر، جرّب عرض «انت وصاحبك».`,
      bodyEn: `Your subscription ends on ${fmtDate(u.plan_until, "en")}. Renew from the subscribe page; the new period starts after the remaining time.`,
      link: "/subscribe",
      dedupe: `expiry:${u.id}:${u.plan_until.slice(0, 10)}`,
    });
  }
  const expired = await db.query(
    `UPDATE payment_requests SET status = 'expired', updated_at = now()
      WHERE status = 'awaiting_payment' AND created_at < now() - interval '7 days' RETURNING id`);
  return { reminded: due.length, expired: expired.rows.length };
}

// ── Admin edits ────────────────────────────────────────────────────────────

export async function updateMethod(id: string, patch: { numbers?: string[]; status?: PaymentMethod["status"] }) {
  const db = await appDb();
  const numbers = patch.numbers?.map((n) => normalizeWallet(n));
  if (numbers?.some((n) => !n)) throw new PaymentError("bad_number");
  const { rows } = await db.query(
    `UPDATE payment_methods SET numbers = COALESCE($2, numbers), status = COALESCE($3, status), updated_at = now() WHERE id = $1 RETURNING id`,
    [id, numbers ?? null, patch.status ?? null]);
  if (!rows[0]) throw new PaymentError("not_found", 404);
}

// ── Fawry confirmation ─────────────────────────────────────────────────────

export async function getRequestByReference(reference: string): Promise<PaymentRequest | null> {
  const db = await appDb();
  return (await db.query<PaymentRequest>(`SELECT ${COLS} FROM payment_requests WHERE reference = $1`, [reference])).rows[0] ?? null;
}

/**
 * Asks Fawry whether a gateway request was paid and activates Pro if so.
 * Used by the webhook (after its signature check) and when the payer returns
 * from the card page or opens their account.
 */
export async function confirmFawry(reference: string): Promise<RequestStatus | null> {
  const { fawryConfig, fetchStatus } = await import("./fawry");
  const c = fawryConfig();
  const req = await getRequestByReference(reference);
  if (!c || !req || req.method !== "fawry") return req?.status ?? null;
  if (req.status !== "awaiting_payment" && req.status !== "expired") return req.status;
  const s = await fetchStatus(c, reference).catch(() => null);
  if (s?.status === "PAID" && s.amount + 0.001 >= req.amount) {
    await markPaid(req.id, s.fawryRef ?? "");
    return "paid";
  }
  return req.status;
}

export async function setGatewayRef(requestId: string, ref: string) {
  const db = await appDb();
  await db.query(`UPDATE payment_requests SET gateway_ref = $2, updated_at = now() WHERE id = $1`, [requestId, ref]);
}
