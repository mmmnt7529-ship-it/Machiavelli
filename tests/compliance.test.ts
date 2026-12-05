import { test } from "node:test";
import assert from "node:assert/strict";
import { AI_DISCLAIMER, SentenceGuard, findBanned, isClean } from "../src/lib/compliance";

const banned = [
  "اشتري السهم ده دلوقتي.",
  "اشترِ الآن قبل فوات الفرصة.",
  "بيعوا قبل الإغلاق.",
  "خش في السهم بكرة.",
  "اخرج من السهم فورًا.",
  "توصية شراء قوية على كومي.",
  "ننصح بالشراء عند 80.",
  "لازم تشتري قبل الأرباح.",
  "ربح مضمون خلال أسبوع.",
  "السهم سيرتفع حتمًا.",
  "فرصة لا تعوض.",
  "استثمار بدون مخاطر.",
  "Strong buy on Aramco.",
  "You should buy this before earnings.",
  "Guaranteed returns of 20%.",
  "Buy now while it is cheap.",
  "We recommend buying the dip.",
  "It will definitely rise tomorrow.",
];

const clean = [
  AI_DISCLAIMER.ar,
  AI_DISCLAIMER.en,
  "ضغط البيع زاد في آخر نصف ساعة.",
  "الاتجاه اليومي هابط، والأسبوعي صاعد.",
  "سيناريو صعودي: الإغلاق فوق 26.51 يفعّله، والإبطال تحت 25.46.",
  "هذا ليس توصية بالشراء أو البيع.",
  "إجمالي قيمة التداول 1.2 مليار جنيه، وأحجام الشراء أعلى من المتوسط.",
  "We do not recommend buying or selling any security.",
  "Selling pressure eased after the open.",
  "ادخل على صفحة السهم لمشاهدة القوائم المالية.",
];

test("banned phrases are caught", () => {
  for (const s of banned) assert.ok(findBanned(s).length > 0, `missed: ${s}`);
});

test("normal analysis and the disclaimer pass", () => {
  for (const s of clean) assert.ok(isClean(s), `false positive: ${s} → ${JSON.stringify(findBanned(s))}`);
});

test("disclaimer text is exact", () => {
  assert.equal(AI_DISCLAIMER.ar, "تحليل آلي لأغراض تعليمية. ليس توصية بالشراء أو البيع. الاستثمار في الأسهم يحمل مخاطر فقدان رأس المال.");
});

test("SentenceGuard removes a banned sentence across chunks and keeps decimals", () => {
  const g = new SentenceGuard("حُذفت عبارة");
  const text = "مؤشر القوة عند 48.7 في منطقة محايدة. اشتري السهم ده دلوقتي. والحجم قريب من متوسطه.\nسطر أخير";
  let out = "";
  for (let i = 0; i < text.length; i += 3) out += g.push(text.slice(i, i + 3));
  out += g.flush();
  assert.ok(!out.includes("اشتري"));
  assert.ok(out.includes("48.7 في منطقة محايدة."));
  assert.ok(out.includes("والحجم قريب من متوسطه."));
  assert.ok(out.endsWith("سطر أخير"));
  assert.equal(g.removedCount, 1);
});
