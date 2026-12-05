import { expect, test } from "@playwright/test";
import { acceptEssentialCookies, axeViolations, collectErrors } from "./helpers";

test.beforeEach(async ({ page }) => acceptEssentialCookies(page));

test("home: Arabic RTL, eight markets, delay and source shown, no page errors", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  for (const name of ["البورصة المصرية", "تداول السعودية", "سوق أبوظبي", "سوق دبي المالي", "بورصة قطر", "بورصة الكويت", "بورصة البحرين", "بورصة مسقط"]) {
    await expect(page.getByText(name).first()).toBeVisible();
  }
  await expect(page.getByText(/متأخر 15/).first()).toBeVisible();
  await expect(page.getByText(/المصدر:/).first()).toBeVisible();
  await expect(page.getByText("تحليل آلي لأغراض تعليمية. ليس توصية بالشراء أو البيع. الاستثمار في الأسهم يحمل مخاطر فقدان رأس المال.").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("English UI lives under /en with LTR", async ({ page }) => {
  await page.goto("/en");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByText("Automated analysis for educational purposes.").first()).toBeVisible();
});

test("stock page: title format, chart with text alternative, free plan lock", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/stock/TASI/2222");
  await expect(page).toHaveTitle(/^سهم أرامكو السعودية 2222: السعر والتحليل اليوم/);
  await expect(page.locator("canvas").first()).toBeVisible();
  await expect(page.getByText(/^شارت 2222 لفترة/)).toBeVisible();
  await page.getByRole("button", { name: "عرض البيانات كجدول" }).click();
  await expect(page.locator("table:has(caption) tbody tr").first()).toBeVisible();
  // Scenarios and levels are Pro: the free page shows the gold lock instead.
  await expect(page.getByText("السيناريوهات الثلاثة ومستويات الدعم والمقاومة متاحة في ميكافيلي برو.")).toBeVisible();
  const reading = await (await page.request.get("/api/reading?market=TASI&symbol=2222")).json();
  expect(reading.full).toBe(false);
  expect(reading.scenarios ?? null).toBeNull();
  expect(errors).toEqual([]);
});

test("ask: answer streams with the disclaimer; chat can be cleared", async ({ page }) => {
  await page.goto("/ask");
  await page.getByRole("textbox", { name: "اسأل ميكافيلي" }).fill("اقرأ لي سهم أرامكو");
  await page.getByRole("button", { name: "إرسال" }).click();
  const answer = page.locator(".card.p-4").filter({ hasText: "أرامكو" }).last();
  await expect(answer.getByText("تحليل آلي لأغراض تعليمية.", { exact: false })).toBeVisible({ timeout: 60_000 });
  await page.reload();
  await expect(page.locator(".card.p-4").filter({ hasText: "أرامكو" }).first()).toBeVisible();
  await page.getByRole("button", { name: "مسح المحادثة" }).click();
  await expect(page.locator(".card.p-4").filter({ hasText: "أرامكو" })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("mb.chat"))).toBeNull();
});

test("screener: free plan locks text search on the server too", async ({ page }) => {
  await page.goto("/screener");
  await expect(page.getByText("فلاتر التقييم والمؤشرات والكتابة بالكلام العادي متاحة في برو.", { exact: true })).toBeVisible();
  const r = await page.request.post("/api/screener", { data: { text: "مكرر أقل من 10" } });
  expect(r.status()).toBe(403);
});

for (const path of ["/", "/stock/TASI/2222", "/market/TASI", "/screener", "/pricing", "/account", "/legal/privacy", "/en"]) {
  test(`axe: no serious violations on ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("load");
    expect(await axeViolations(page)).toEqual([]);
  });
}
