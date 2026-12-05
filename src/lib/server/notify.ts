import "server-only";
import { sendMail } from "./mail";

/**
 * Instant alerts to the site owner (new payment to review, failures).
 * Telegram via a bot (TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID) and email to
 * OWNER_EMAIL. Either may be missing; both are tried, neither blocks the caller.
 */
export async function notifyOwner(subject: string, lines: string[], link?: string) {
  const text = [subject, ...lines, link].filter(Boolean).join("\n");
  const jobs: Promise<unknown>[] = [];
  const bot = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  if (bot && chat) {
    jobs.push(fetch(`https://api.telegram.org/bot${bot}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true }),
      signal: AbortSignal.timeout(8000),
    }).then((r) => { if (!r.ok) console.error("[notify] telegram", r.status); }));
  }
  const owner = process.env.OWNER_EMAIL;
  if (owner) jobs.push(sendMail({ to: owner, subject, text }));
  if (!jobs.length) console.log(`[notify:dev] ${text}`);
  await Promise.allSettled(jobs);
}
