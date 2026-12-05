import "server-only";

/**
 * Outgoing email. Uses Resend when RESEND_API_KEY is set (any provider with an
 * HTTP API can replace this one function). Without a key — local development —
 * the message is printed to the server log instead, so sign-in links still work.
 */
export interface Mail { to: string; subject: string; text: string; html?: string }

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
      body: JSON.stringify({ from, to: [m.to], subject: m.subject, text: m.text, html: m.html }),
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
