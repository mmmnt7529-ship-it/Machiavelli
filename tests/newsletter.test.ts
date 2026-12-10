import { test } from "node:test";
import assert from "node:assert/strict";
import { personalize, renderIssueHtml, renderIssueText, EMAIL, UNSUB } from "../src/lib/newsletter/render";
import { scrubIssue } from "../src/lib/newsletter/scrub";
import type { Issue } from "../src/lib/newsletter/types";
import { normalizeEmail } from "../src/lib/payments/normalize";
import { DEFAULT_PRICES, duoSaving } from "../src/lib/plans";

const issue = (): Issue => ({
  subject: "ميكافيلي: الأسبوع ده", preheader: "الخلاصة", greeting: "أهلًا <b>يا جماعة</b>", asOf: "حتى إغلاق الخميس",
  tldr: ["EGX30 طلع 2.1% [1]"],
  sections: [{ id: "market", title: "السوق", paragraphs: ["المؤشر قفل عند 40,000 نقطة [1، 2]."], bullets: ["السيولة 5 مليار ج.م [2]"] }],
  tables: [{ title: "المؤشرات", headers: ["المؤشر", "التغير"], rows: [["EGX30", "2.1% [1]"]] }],
  spotlight: [{ symbol: "COMI", name: "التجاري الدولي", why: "حجم غير عادي [2]", facts: ["قفل عند 80 ج.م [1]"],
    scenarios: [{ label: "لو كمّل", trigger: "ثبات فوق 82 ج.م", invalidation: "إغلاق تحت 78 ج.م" }], risks: ["سيولة السوق"] }],
  calendar: [{ date: "15 ديسمبر", event: "عمومية [2]" }],
  lesson: { title: "حدود السعر", body: "البورصة بتحدد أقصى تغير في اليوم." },
  risks: ["قرار الفايدة"],
  sources: [
    { title: "تقرير البورصة", publisher: "EGX", date: "2026-12-10", url: "https://www.egx.com.eg/report" },
    { title: "خبر", publisher: "Mubasher", date: "2026-12-09", url: "javascript:alert(1)" },
  ],
});

test("html escapes text, links citations and keeps placeholders", () => {
  const html = renderIssueHtml(issue(), { siteUrl: "https://example.com" });
  assert.ok(!html.includes("<b>يا جماعة</b>"), "model text is escaped");
  assert.ok(html.includes('href="https://www.egx.com.eg/report"'), "[1] links to its source");
  assert.ok(!html.includes("javascript:"), "unsafe source URLs are dropped");
  assert.ok(html.includes("[2]"), "unlinked citations still show");
  assert.ok(html.includes(UNSUB) && html.includes(EMAIL));
  assert.ok(html.includes("ليس توصية بالشراء أو البيع"), "carries the disclaimer");
});

test("personalize fills the per-recipient values", () => {
  const html = personalize(renderIssueHtml(issue(), { siteUrl: "https://x" }), "a&b@example.com", "https://x/u?t=1&y=2", true);
  assert.ok(!html.includes(UNSUB) && !html.includes(EMAIL));
  assert.ok(html.includes("a&amp;b@example.com") && html.includes("https://x/u?t=1&amp;y=2"));
  const text = personalize(renderIssueText(issue(), { siteUrl: "https://x" }), "a@b.co", "https://x/u", false);
  assert.ok(text.includes("https://x/u") && text.includes("[1] تقرير البورصة"));
});

test("scrub removes orders and promises but keeps the rest", () => {
  const i = issue();
  i.sections[0]!.paragraphs = ["المؤشر طلع 2%. اشتري السهم ده دلوقتي. السيولة زادت."];
  i.risks = ["ربح مضمون في البنوك", "قرار الفايدة"];
  const { issue: out, removed } = scrubIssue(i);
  assert.equal(removed, 2);
  assert.equal(out.sections[0]!.paragraphs[0], "المؤشر طلع 2%. السيولة زادت.");
  assert.deepEqual(out.risks, ["قرار الفايدة"]);
  assert.equal(out.sources[0]!.url, "https://www.egx.com.eg/report");
});

test("emails and the duo price", () => {
  assert.equal(normalizeEmail("  Ahmed@Example.COM "), "ahmed@example.com");
  assert.equal(normalizeEmail("not-an-email"), null);
  assert.equal(normalizeEmail("a@b"), null);
  assert.equal(DEFAULT_PRICES.yearly, 535);
  assert.equal(DEFAULT_PRICES.duoYearly, 750);
  assert.equal(duoSaving(DEFAULT_PRICES), 320);
});
