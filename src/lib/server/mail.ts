import "server-only";

/**
 * Outgoing email. Uses Resend when RESEND_API_KEY is set (any provider with an
 * HTTP API can replace this one function). Without a key — local development —
 * the message is printed to the server log instead, so sign-in links still work.
 */
export interface Mail { to: string; subject: string; text: string; html?: string; headers?: Record<string, string> }

export const mailConfigured = () => !!process.env.RESEND_API_KEY;

export async function sendMail(m: Mail): Promise<{ sent: boolean }> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM ?? "Machiavelli Bourse <no-reply@example.com>";
  if (!key) {
    console.log(`[mail:dev] to=${m.to} subject=${m.subject}\n${m.text}`);
    return { sent: false };
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [m.to], subject: m.subject, text: m.text, html: m.html, headers: m.headers }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) console.error("[mail] send failed", res.status, await res.text().catch(() => ""));
    return { sent: res.ok };
  } catch (e) {
    console.error("[mail] send failed", (e as Error).message);
    return { sent: false };
  }
}

/** Minimal RTL-safe HTML wrapper for transactional emails. */
export function mailHtml(lines: string[], cta?: { label: string; href: string }, dir: "rtl" | "ltr" = "rtl") {
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  return `<!doctype html><html dir="${dir}"><body style="font-family:Tahoma,Arial,sans-serif;background:#f4eee2;color:#1c1712;padding:24px">
<div style="max-width:520px;margin:auto;background:#fbf8f1;border:1px solid #e2d9c6;border-radius:8px;padding:24px;text-align:${dir === "rtl" ? "right" : "left"}">
<p style="font-size:20px;font-weight:bold;color:#7d5f17;margin:0 0 16px">ميكافيلي البورصة</p>
${lines.map((l) => `<p style="line-height:1.8;margin:0 0 12px">${esc(l)}</p>`).join("")}
${cta ? `<p style="margin:20px 0"><a href="${esc(cta.href)}" style="background:#7d5f17;color:#fbf8f1;padding:10px 18px;border-radius:6px;text-decoration:none;display:inline-block">${esc(cta.label)}</a></p>` : ""}
</div></body></html>`;
}

/**
 * Many messages at once (newsletter). Resend's batch endpoint takes up to 100
 * per call; each message keeps its own recipient and unsubscribe headers.
 * Returns which recipients were accepted.
 */
export async function sendBatch(list: Mail[], from = process.env.NEWSLETTER_FROM ?? process.env.MAIL_FROM): Promise<boolean[]> {
  const key = process.env.RESEND_API_KEY;
  const sender = from ?? "Machiavelli Bourse <no-reply@example.com>";
  if (!key) {
    for (const m of list) console.log(`[mail:dev] to=${m.to} subject=${m.subject}`);
    return list.map(() => false);
  }
  const out: boolean[] = [];
  for (let i = 0; i < list.length; i += 100) {
    const chunk = list.slice(i, i + 100);
    let ok = false;
    for (let attempt = 0; attempt < 3 && !ok; attempt++) {
      try {
        const res = await fetch("https://api.resend.com/emails/batch", {
          method: "POST",
          headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify(chunk.map((m) => ({ from: sender, to: [m.to], subject: m.subject, text: m.text, html: m.html, headers: m.headers }))),
          signal: AbortSignal.timeout(30_000),
        });
        ok = res.ok;
        if (!ok) {
          console.error("[mail] batch failed", res.status, await res.text().catch(() => ""));
          if (res.status !== 429 && res.status < 500) break;
          await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
        }
      } catch (e) {
        console.error("[mail] batch failed", (e as Error).message);
      }
    }
    out.push(...chunk.map(() => ok));
    // Resend allows a few requests per second; stay well under it.
    await new Promise((r) => setTimeout(r, 700));
  }
  return out;
}
