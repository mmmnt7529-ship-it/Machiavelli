/**
 * Renders an issue to email HTML and plain text. Pure (no server imports) so
 * the admin preview and the tests use the same code as the sender.
 *
 * Per-recipient values are placeholders filled at send time:
 * {{UNSUB_URL}} and {{EMAIL}}.
 */
import { AI_DISCLAIMER } from "../compliance";
import type { Issue } from "./types";

export const UNSUB = "{{UNSUB_URL}}";
export const EMAIL = "{{EMAIL}}";

const C = { bg: "#f4eee2", card: "#fbf8f1", line: "#e2d9c6", gold: "#7d5f17", text: "#1c1712", muted: "#6b6152", up: "#1f7a4d", down: "#a33a2b", soft: "#f1e7d2" };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const safeUrl = (u: string) => (/^https?:\/\//i.test(u) ? u : null);

/** Escapes text and turns [n] citations into small links to the n-th source. */
function rich(text: string, issue: Issue): string {
  return esc(text).replace(/\[(\d{1,2})(?:\s*[,،]\s*(\d{1,2}))*\]/g, (m) => {
    const nums = m.slice(1, -1).split(/\s*[,،]\s*/).map(Number);
    return nums.map((n) => {
      const url = safeUrl(issue.sources[n - 1]?.url ?? "");
      return url
        ? `<sup><a href="${esc(url)}" style="color:${C.gold};text-decoration:none;font-size:11px">[${n}]</a></sup>`
        : `<sup style="font-size:11px;color:${C.muted}">[${n}]</sup>`;
    }).join("");
  });
}

const p = (html: string, extra = "") => `<p style="margin:0 0 12px;line-height:1.9;font-size:16px;${extra}">${html}</p>`;
const h2 = (t: string) => `<h2 style="margin:28px 0 10px;font-size:20px;color:${C.gold};border-bottom:1px solid ${C.line};padding-bottom:6px">${esc(t)}</h2>`;
const ul = (items: string[], issue: Issue) =>
  items.length ? `<ul style="margin:0 0 12px;padding-inline-start:20px;line-height:1.9;font-size:16px">${items.map((i) => `<li style="margin-bottom:4px">${rich(i, issue)}</li>`).join("")}</ul>` : "";

export interface RenderOpts { siteUrl: string; kindLabel?: string }

export function renderIssueHtml(issue: Issue, o: RenderOpts): string {
  const parts: string[] = [];
  parts.push(`<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(issue.preheader)}</div>`);
  parts.push(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg}"><tr><td align="center" style="padding:20px 10px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;background:${C.card};border:1px solid ${C.line};border-radius:10px"><tr><td style="padding:26px 24px;text-align:right;color:${C.text}">`);
  parts.push(`<div style="font-size:22px;font-weight:bold;color:${C.gold}">♞ نشرة ميكافيلي</div>
<div style="font-size:13px;color:${C.muted};margin:4px 0 18px">${esc(o.kindLabel ?? "")}${o.kindLabel ? " · " : ""}${esc(issue.asOf)}</div>`);
  parts.push(p(rich(issue.greeting, issue)));

  if (issue.tldr.length) {
    parts.push(`<div style="background:${C.soft};border-radius:8px;padding:14px 16px;margin:8px 0 6px"><div style="font-weight:bold;margin-bottom:6px">الخلاصة في سطور</div>${ul(issue.tldr, issue)}</div>`);
  }

  for (const s of issue.sections) {
    parts.push(h2(s.title));
    for (const para of s.paragraphs) parts.push(p(rich(para, issue)));
    parts.push(ul(s.bullets, issue));
  }

  for (const t of issue.tables) {
    if (!t.rows.length) continue;
    parts.push(`<div style="font-weight:bold;margin:18px 0 6px">${esc(t.title)}</div>
<table role="presentation" width="100%" cellpadding="6" cellspacing="0" style="border-collapse:collapse;font-size:14px">
<tr>${t.headers.map((h) => `<th style="background:${C.soft};border:1px solid ${C.line};text-align:right">${esc(h)}</th>`).join("")}</tr>
${t.rows.map((r) => `<tr>${r.map((c) => `<td style="border:1px solid ${C.line};text-align:right">${rich(c, issue)}</td>`).join("")}</tr>`).join("\n")}
</table>`);
  }

  if (issue.spotlight.length) {
    parts.push(h2("أسهم تحت المجهر 🔎"));
    for (const st of issue.spotlight) {
      parts.push(`<div style="border:1px solid ${C.line};border-radius:8px;padding:14px 16px;margin:0 0 14px">
<div style="font-size:18px;font-weight:bold">${esc(st.name)} <span dir="ltr" style="color:${C.muted};font-size:14px">(${esc(st.symbol)})</span></div>
${p(rich(st.why, issue), "margin-top:6px")}
${ul(st.facts, issue)}
${st.scenarios.map((sc) => `<div style="margin:6px 0;font-size:15px;line-height:1.8"><b>${esc(sc.label)}:</b> ${rich(sc.trigger, issue)} <span style="color:${C.muted}">— يبطل لو: ${rich(sc.invalidation, issue)}</span></div>`).join("")}
${st.risks.length ? `<div style="margin-top:8px;font-size:14px;color:${C.down}"><b>خلّي بالك:</b> ${st.risks.map((r) => rich(r, issue)).join(" · ")}</div>` : ""}
</div>`);
    }
  }

  if (issue.calendar.length) {
    parts.push(h2("أجندة الأيام الجاية 🗓️"));
    parts.push(`<table role="presentation" width="100%" cellpadding="6" cellspacing="0" style="border-collapse:collapse;font-size:15px">${issue.calendar.map((c) =>
      `<tr><td style="border-bottom:1px solid ${C.line};white-space:nowrap;color:${C.gold};font-weight:bold;width:1%">${esc(c.date)}</td><td style="border-bottom:1px solid ${C.line}">${rich(c.event, issue)}</td></tr>`).join("")}</table>`);
  }

  if (issue.risks.length) { parts.push(h2("مخاطر على الرادار")); parts.push(ul(issue.risks, issue)); }

  if (issue.lesson.title) {
    parts.push(`<div style="background:${C.soft};border-radius:8px;padding:14px 16px;margin:24px 0 6px">
<div style="font-weight:bold;color:${C.gold};margin-bottom:6px">💡 درس الأسبوع: ${esc(issue.lesson.title)}</div>${p(rich(issue.lesson.body, issue), "margin:0")}</div>`);
  }

  const sources = issue.sources.map((s, i) => ({ s, i })).filter(({ s }) => safeUrl(s.url));
  if (sources.length) {
    parts.push(`<div style="margin-top:26px;font-size:13px;color:${C.muted}"><div style="font-weight:bold;margin-bottom:4px">المصادر</div><ol style="margin:0;padding-inline-start:20px;line-height:1.8">${sources.map(({ s, i }) =>
      `<li value="${i + 1}"><a href="${esc(s.url)}" style="color:${C.muted}">${esc(s.title)}</a> — ${esc(s.publisher)}${s.date ? `، ${esc(s.date)}` : ""}</li>`).join("")}</ol></div>`);
  }

  parts.push(`<p style="margin:22px 0 0;text-align:center"><a href="${esc(o.siteUrl)}" style="background:${C.gold};color:${C.card};padding:11px 22px;border-radius:6px;text-decoration:none;display:inline-block;font-weight:bold">افتح ميكافيلي البورصة</a></p>`);
  parts.push(`<div style="margin-top:26px;border-top:1px solid ${C.line};padding-top:14px;font-size:12px;color:${C.muted};line-height:1.8">
${esc(AI_DISCLAIMER.ar)} البحث ده اتعمل بمساعدة الذكاء الاصطناعي من مصادر منشورة، وممكن يكون فيه أخطاء، فراجع المصدر قبل أي قرار.<br>
وصلتك الرسالة دي على ${EMAIL} عشان انت اشتركت في نشرة ميكافيلي. <a href="${UNSUB}" style="color:${C.muted}">إلغاء الاشتراك بضغطة واحدة</a>.
</div>`);
  parts.push(`</td></tr></table></td></tr></table>`);
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(issue.subject)}</title></head><body style="margin:0;padding:0;background:${C.bg};font-family:Tahoma,Arial,sans-serif">${parts.join("\n")}</body></html>`;
}

export function renderIssueText(issue: Issue, o: RenderOpts): string {
  const L: string[] = [`نشرة ميكافيلي — ${issue.asOf}`, "", issue.greeting, ""];
  if (issue.tldr.length) L.push("الخلاصة:", ...issue.tldr.map((x) => `• ${x}`), "");
  for (const s of issue.sections) L.push(`## ${s.title}`, ...s.paragraphs, ...s.bullets.map((b) => `• ${b}`), "");
  for (const t of issue.tables) if (t.rows.length) L.push(t.title, t.headers.join(" | "), ...t.rows.map((r) => r.join(" | ")), "");
  if (issue.spotlight.length) {
    L.push("## أسهم تحت المجهر");
    for (const st of issue.spotlight) {
      L.push(`${st.name} (${st.symbol})`, st.why, ...st.facts.map((f) => `• ${f}`),
        ...st.scenarios.map((sc) => `- ${sc.label}: ${sc.trigger} (يبطل لو: ${sc.invalidation})`),
        ...(st.risks.length ? [`خلّي بالك: ${st.risks.join(" · ")}`] : []), "");
    }
  }
  if (issue.calendar.length) L.push("## أجندة الأيام الجاية", ...issue.calendar.map((c) => `${c.date}: ${c.event}`), "");
  if (issue.risks.length) L.push("## مخاطر على الرادار", ...issue.risks.map((r) => `• ${r}`), "");
  if (issue.lesson.title) L.push(`## درس الأسبوع: ${issue.lesson.title}`, issue.lesson.body, "");
  if (issue.sources.length) L.push("المصادر:", ...issue.sources.map((s, i) => `[${i + 1}] ${s.title} — ${s.publisher} ${s.date} ${s.url}`), "");
  L.push(o.siteUrl, "", AI_DISCLAIMER.ar, `إلغاء الاشتراك: ${UNSUB}`);
  return L.join("\n");
}

/** Fills the per-recipient placeholders. */
export function personalize(body: string, email: string, unsubUrl: string, html: boolean): string {
  const e = html ? esc(email) : email;
  const u = html ? esc(unsubUrl) : unsubUrl;
  return body.split(EMAIL).join(e).split(UNSUB).join(u);
}
