import "server-only";
import { randomBytes } from "node:crypto";
import { runResearch, ResearchError } from "../ai/research";
import { aiEnabled } from "../ai/client";
import { normalizeEmail } from "../payments/normalize";
import { personalize, renderIssueHtml, renderIssueText } from "../newsletter/render";
import type { Issue, IssueKind } from "../newsletter/types";
import { appDb } from "./appdb";
import { mailHtml, sendBatch, sendMail } from "./mail";
import { notifyOwner } from "./notify";
import { hashToken, newToken } from "./session";
import { appOrigin } from "./urls";

/**
 * «نشرة ميكافيلي»: an opt-in research newsletter.
 *
 * Only people who asked for it receive it (Egypt PDPL 151/2020 requires
 * consent for direct electronic marketing; mailbox providers block senders
 * who mail lists people never joined). Every address is confirmed by a
 * one-time link before it gets anything, every email carries a one-click
 * unsubscribe, and imported lists get one invitation only.
 */

export const CONSENT_TEXT_AR = "موافق أستلم نشرة ميكافيلي البحثية على الإيميل، وأقدر ألغي في أي وقت بضغطة واحدة.";
export const CONSENT_TEXT_IMPORT = "Imported by the site owner, who confirmed these people asked to hear from Machiavelli Bourse; each one must confirm by email before receiving anything.";

export type SubStatus = "pending" | "active" | "unsubscribed" | "bounced";
export class NewsletterError extends Error {
  constructor(public code: string, public status = 400) { super(code); }
}

const unsubUrl = (token: string) => `${appOrigin()}/newsletter/unsubscribe?t=${token}`;
const oneClickUrl = (token: string) => `${appOrigin()}/api/newsletter/unsubscribe?t=${token}`;

async function sendConfirmation(email: string, token: string, imported: boolean) {
  const link = `${appOrigin()}/newsletter/confirm?token=${token}`;
  const lines = imported
    ? [
        "أهلًا بيك 👋",
        "إحنا «ميكافيلي البورصة»، وبنبعت نشرة بحثية عن البورصة المصرية: حركة السوق، الأسهم اللي عليها كلام، الإفصاحات، وأجندة الأسبوع الجاي، كلها بمصادرها.",
        "لو عايز توصلك، دوس على الزرار وخلاص. لو مش عايز، تجاهل الرسالة دي ومش هنبعتلك تاني.",
      ]
    : [
        "أهلًا بيك في نشرة ميكافيلي 👋",
        "فاضل خطوة واحدة: دوس على الزرار عشان نتأكد إن الإيميل ده بتاعك. من غير التأكيد مش هيوصلك حاجة.",
        "لو انت ماطلبتش الاشتراك، تجاهل الرسالة دي.",
      ];
  await sendMail({
    to: email,
    subject: imported ? "تحب توصلك نشرة ميكافيلي عن البورصة المصرية؟" : "أكّد اشتراكك في نشرة ميكافيلي",
    text: `${lines.join("\n")}\n\n${link}`,
    html: mailHtml(lines, { label: "أيوه، عايز النشرة", href: link }),
  });
}

/** Sign-up from the site. Re-sending the confirmation is limited to once every 10 minutes per address. */
export async function subscribe(rawEmail: string, name: string | null): Promise<"confirm_sent" | "already" | "wait"> {
  const email = normalizeEmail(rawEmail);
  if (!email) throw new NewsletterError("bad_email");
  const db = await appDb();
  const token = newToken();
  const { rows: [row] } = await db.query<{ status: SubStatus; recent: boolean }>(
    `SELECT status, (invited_at > now() - interval '10 minutes') AS recent FROM newsletter_subscribers WHERE email = $1`, [email]);
  if (row?.status === "active") return "already";
  if (row?.recent) return "wait";
  await db.query(
    `INSERT INTO newsletter_subscribers (email, name, source, status, confirm_token_hash, unsub_token, consent_text, consent_at, invited_at)
     VALUES ($1, $2, 'site', 'pending', $3, $4, $5, now(), now())
     ON CONFLICT (email) DO UPDATE SET status = 'pending', confirm_token_hash = EXCLUDED.confirm_token_hash,
       name = COALESCE(EXCLUDED.name, newsletter_subscribers.name), consent_text = EXCLUDED.consent_text,
       consent_at = now(), invited_at = now(), unsubscribed_at = NULL`,
    [email, name?.trim().slice(0, 80) || null, hashToken(token), newToken(), CONSENT_TEXT_AR]);
  await sendConfirmation(email, token, false);
  return "confirm_sent";
}

export async function confirm(token: string): Promise<boolean> {
  const db = await appDb();
  const { rows } = await db.query(
    `UPDATE newsletter_subscribers SET status = 'active', confirmed_at = now(), confirm_token_hash = NULL
      WHERE confirm_token_hash = $1 AND status = 'pending' RETURNING id`, [hashToken(token)]);
  return rows.length > 0;
}

export async function unsubscribe(token: string): Promise<boolean> {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return false;
  const db = await appDb();
  const { rows } = await db.query(
    `UPDATE newsletter_subscribers SET status = 'unsubscribed', unsubscribed_at = now(), confirm_token_hash = NULL
      WHERE unsub_token = $1 RETURNING id`, [token]);
  return rows.length > 0;
}

/**
 * Imports people who already asked the owner to hear from the site. Each new
 * address gets one invitation to confirm; nobody is mailed the newsletter
 * before confirming. Addresses that unsubscribed before are never re-invited.
 */
export async function importList(raw: string): Promise<{ invited: number; skipped: number; invalid: number }> {
  const found = raw.split(/[\s,;]+/).filter(Boolean);
  const emails = [...new Set(found.map((e) => normalizeEmail(e.replace(/^<|>$/g, ""))).filter((e): e is string => !!e))].slice(0, 5000);
  const db = await appDb();
  let invited = 0, skipped = 0;
  for (const email of emails) {
    const token = newToken();
    const { rows } = await db.query(
      `INSERT INTO newsletter_subscribers (email, source, status, confirm_token_hash, unsub_token, consent_text, consent_at, invited_at)
       VALUES ($1, 'import', 'pending', $2, $3, $4, now(), now()) ON CONFLICT (email) DO NOTHING RETURNING id`,
      [email, hashToken(token), newToken(), CONSENT_TEXT_IMPORT]);
    if (!rows.length) { skipped++; continue; }
    await sendConfirmation(email, token, true);
    invited++;
  }
  return { invited, skipped, invalid: found.length - emails.length };
}

export async function stats() {
  const db = await appDb();
  const { rows } = await db.query<{ status: SubStatus; n: number }>(`SELECT status, count(*)::int AS n FROM newsletter_subscribers GROUP BY status`);
  const by = Object.fromEntries(rows.map((r) => [r.status, r.n])) as Partial<Record<SubStatus, number>>;
  return { active: by.active ?? 0, pending: by.pending ?? 0, unsubscribed: by.unsubscribed ?? 0, bounced: by.bounced ?? 0 };
}

// ── Issues ─────────────────────────────────────────────────────────────────

export interface IssueRow {
  id: string; kind: IssueKind; focus: string | null; status: "generating" | "draft" | "sending" | "sent" | "failed";
  subject: string | null; preheader: string | null; error: string | null; usage: unknown;
  created_by: string | null; created_at: string; sent_at: string | null; sent_count: number;
}
const ISSUE_COLS = `id, kind, focus, status, subject, preheader, error, usage, created_by, sent_count,
  to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS created_at,
  to_char(sent_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS sent_at`;

const g = globalThis as unknown as { __mbResearch?: Map<string, string[]> };
const progress = (g.__mbResearch ??= new Map());

export async function listIssues(): Promise<(IssueRow & { progress?: string[] })[]> {
  const db = await appDb();
  const rows = (await db.query<IssueRow>(`SELECT ${ISSUE_COLS} FROM newsletter_issues ORDER BY created_at DESC LIMIT 30`)).rows;
  return rows.map((r) => (r.status === "generating" ? { ...r, progress: progress.get(r.id)?.slice(-12) ?? [] } : r));
}

export async function issueHtml(id: string): Promise<string | null> {
  const db = await appDb();
  const { rows: [r] } = await db.query<{ html: string | null }>(`SELECT html FROM newsletter_issues WHERE id = $1`, [id]);
  return r?.html ? personalize(r.html, "you@example.com", "#", true) : null;
}

const KIND_LABEL: Record<IssueKind, string> = { weekly: "العدد الأسبوعي", daily: "نشرة اليوم", special: "عدد خاص" };

/**
 * Starts the research agent in the background (it can take several minutes)
 * and returns the new issue id at once. The admin page polls listIssues().
 */
export async function startIssue(kind: IssueKind, focus: string | null, by: string): Promise<string> {
  if (!aiEnabled()) throw new NewsletterError("ai_disabled", 503);
  const db = await appDb();
  const busy = await db.query(`SELECT 1 FROM newsletter_issues WHERE status = 'generating' AND created_at > now() - interval '45 minutes'`);
  if (busy.rows.length) throw new NewsletterError("already_generating", 409);
  const { rows: [row] } = await db.query<{ id: string }>(
    `INSERT INTO newsletter_issues (kind, focus, created_by) VALUES ($1, $2, $3) RETURNING id`, [kind, focus?.slice(0, 500) || null, by]);
  const id = row!.id;
  const lines: string[] = [];
  progress.set(id, lines);
  void (async () => {
    try {
      const r = await runResearch({ kind, focus, onProgress: (l) => { lines.push(l); if (lines.length > 200) lines.shift(); } });
      const siteUrl = appOrigin();
      const html = renderIssueHtml(r.issue, { siteUrl, kindLabel: KIND_LABEL[kind] });
      const text = renderIssueText(r.issue, { siteUrl });
      await db.query(
        `UPDATE newsletter_issues SET status = 'draft', subject = $2, preheader = $3, content = $4, html = $5, text_body = $6, usage = $7 WHERE id = $1`,
        [id, r.issue.subject, r.issue.preheader, JSON.stringify({ issue: r.issue, dossier: r.dossier }), html, text,
          JSON.stringify({ ...r.usage, removedSentences: r.removedSentences })]);
      await notifyOwner(`مسودة نشرة ميكافيلي جاهزة: ${r.issue.subject}`, ["راجعها وابعتها من لوحة النشرة."], `${siteUrl}/admin/newsletter`);
    } catch (e) {
      const code = e instanceof ResearchError ? e.code : "internal";
      console.error("[newsletter] research failed", (e as Error).message);
      await db.query(`UPDATE newsletter_issues SET status = 'failed', error = $2 WHERE id = $1`, [id, `${code}: ${(e as Error).message}`.slice(0, 500)]);
    } finally {
      setTimeout(() => progress.delete(id), 10 * 60_000);
    }
  })();
  return id;
}

async function loadForSend(id: string) {
  const db = await appDb();
  const { rows: [r] } = await db.query<{ subject: string; html: string; text_body: string; status: string }>(
    `SELECT subject, html, text_body, status FROM newsletter_issues WHERE id = $1`, [id]);
  if (!r?.html) throw new NewsletterError("not_found", 404);
  return r;
}

const headersFor = (token: string) => ({
  "List-Unsubscribe": `<${oneClickUrl(token)}>`,
  "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
});

/** Sends one copy to the owner to check how it looks in a real inbox. */
export async function sendTest(id: string, to: string) {
  const r = await loadForSend(id);
  const email = normalizeEmail(to);
  if (!email) throw new NewsletterError("bad_email");
  await sendMail({
    to: email, subject: `[تجربة] ${r.subject}`,
    html: personalize(r.html, email, unsubUrl("test"), true), text: personalize(r.text_body, email, unsubUrl("test"), false),
  });
}

/**
 * Sends a draft to every confirmed subscriber. The status moves draft → sending
 * in one statement, so a double click can't send twice; deliveries are recorded
 * per subscriber, so a resumed send skips people already served.
 */
export async function sendIssue(id: string): Promise<{ sent: number; failed: number }> {
  const db = await appDb();
  const { rows: claimed } = await db.query(`UPDATE newsletter_issues SET status = 'sending' WHERE id = $1 AND status = 'draft' RETURNING id`, [id]);
  if (!claimed.length) throw new NewsletterError("not_draft", 409);
  const r = await loadForSend(id);
  const subs = (await db.query<{ id: string; email: string; unsub_token: string }>(
    `SELECT s.id, s.email, s.unsub_token FROM newsletter_subscribers s
      WHERE s.status = 'active' AND NOT EXISTS (SELECT 1 FROM newsletter_deliveries d WHERE d.issue_id = $1 AND d.subscriber_id = s.id AND d.ok)
      ORDER BY s.confirmed_at`, [id])).rows;
  let sent = 0, failed = 0;
  for (let i = 0; i < subs.length; i += 100) {
    const chunk = subs.slice(i, i + 100);
    const ok = await sendBatch(chunk.map((s) => ({
      to: s.email, subject: r.subject, headers: headersFor(s.unsub_token),
      html: personalize(r.html, s.email, unsubUrl(s.unsub_token), true),
      text: personalize(r.text_body, s.email, unsubUrl(s.unsub_token), false),
    })));
    for (const [j, s] of chunk.entries()) {
      await db.query(
        `INSERT INTO newsletter_deliveries (issue_id, subscriber_id, ok) VALUES ($1, $2, $3)
         ON CONFLICT (issue_id, subscriber_id) DO UPDATE SET ok = EXCLUDED.ok, sent_at = now()`, [id, s.id, ok[j]]);
      if (ok[j]) sent++; else failed++;
    }
  }
  await db.query(
    `UPDATE newsletter_issues SET status = $2, sent_at = now(),
       sent_count = (SELECT count(*) FROM newsletter_deliveries WHERE issue_id = $1 AND ok) WHERE id = $1`,
    [id, failed ? "draft" : "sent"]);
  return { sent, failed };
}

/**
 * Daily hook from the worker. NEWSLETTER_AUTO=weekly drafts the weekly issue
 * on Friday (Cairo); =daily drafts one the morning after each EGX session. The draft
 * waits for the owner's review unless NEWSLETTER_AUTOSEND=true.
 */
export async function autoRun(now = new Date()): Promise<{ started: string | null }> {
  const mode = process.env.NEWSLETTER_AUTO ?? "off";
  if (mode === "off" || !aiEnabled()) return { started: null };
  const wd = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "Africa/Cairo" }).format(now);
  const db = await appDb();
  if (mode === "weekly") {
    if (wd !== "Fri") return { started: null };
    const recent = await db.query(`SELECT 1 FROM newsletter_issues WHERE kind = 'weekly' AND status <> 'failed' AND created_at > now() - interval '5 days'`);
    if (recent.rows.length) return { started: null };
    return { started: await autoStart("weekly") };
  }
  if (mode === "daily") {
    // The worker calls this once a day, early morning Cairo: Mon–Fri mornings cover the Sun–Thu sessions.
    if (wd === "Sat" || wd === "Sun") return { started: null };
    const recent = await db.query(`SELECT 1 FROM newsletter_issues WHERE kind = 'daily' AND status <> 'failed' AND created_at > now() - interval '20 hours'`);
    if (recent.rows.length) return { started: null };
    return { started: await autoStart("daily") };
  }
  return { started: null };
}

async function autoStart(kind: IssueKind) {
  const id = await startIssue(kind, null, "auto");
  if (process.env.NEWSLETTER_AUTOSEND === "true") {
    const db = await appDb();
    // Poll the background job, then send.
    void (async () => {
      for (let i = 0; i < 90; i++) {
        await new Promise((r) => setTimeout(r, 30_000));
        const { rows: [r] } = await db.query<{ status: string }>(`SELECT status FROM newsletter_issues WHERE id = $1`, [id]);
        if (r?.status === "draft") { await sendIssue(id).catch((e) => console.error("[newsletter] auto send", e)); return; }
        if (r?.status !== "generating") return;
      }
    })();
  }
  return id;
}

export type { Issue };
