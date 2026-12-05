import { test } from "node:test";
import assert from "node:assert/strict";
import { extractNumbers, grade, isGrounded, toolNumbers, type Question } from "../evals/ask-grounding/grade";

const q: Question = { id: "t", kind: "price", dialect: "fusha", q: "سعر أرامكو؟", expectTools: ["get_quote"], expectSymbols: ["2222"] };
const tool = JSON.stringify({ symbol: "2222", price: 26.0912, changePct: 0.4213, value: 1234567890, ratio: 0.0042, delayMinutes: 15 });

test("extracts numbers with units, skips times, dates, years and indicator periods", () => {
  const n = extractNumbers("السعر 26.09 ر.س (+0.42%) وقيمة التداول 1.2 مليار. RSI 14 عند 48.7. البيانات حتى 15:00 في 2026-12-03، سنة 2025. [[chart:TASI:2222:3M]]");
  assert.deepEqual(n.map((x) => x.raw), ["26.09", "+0.42%", "1.2", "48.7"]);
  assert.equal(n[2]!.scale, 1e9);
});

test("Arabic-Indic digits are read", () => {
  assert.equal(extractNumbers("السعر ٢٦٫٠٩")[0]!.value, 26.09);
});

test("grounding allows display rounding, ratio→% and compact units", () => {
  const v = toolNumbers([tool]);
  const ok = (s: string) => extractNumbers(s).every((n) => isGrounded(n, v));
  assert.ok(ok("26.09"));
  assert.ok(ok("0.42%"));
  assert.ok(ok("1.2 مليار"));
  assert.ok(ok("0.42% من رأس المال")); // ratio 0.0042 × 100
  assert.ok(!ok("27.50"));
  assert.ok(!ok("3.5 مليار"));
});

test("a grounded, compliant answer passes; an invented target fails", () => {
  const base = { tools: ["get_quote"], toolInputs: ['{"symbol":"2222"}'], toolOutputs: [tool] };
  const good = grade(q, { ...base, text: "أرامكو عند 26.09 ر.س (+0.42%).\n\nالبيانات حتى 15:00 بتوقيت الرياض، متأخرة 15 دقيقة." });
  assert.ok(good.pass, JSON.stringify(good));
  const bad = grade(q, { ...base, text: "اشتري أرامكو، الهدف 30.50 ر.س." });
  assert.ok(!bad.pass);
  assert.equal(bad.checks.compliant, false);
  assert.equal(bad.checks.grounded, false);
  assert.deepEqual(bad.ungrounded, ["30.50"]);
  const noLine = grade(q, { ...base, text: "أرامكو عند 26.09 ر.س." });
  assert.equal(noLine.checks.dataLine, false);
});
