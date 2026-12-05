import { expect, test } from "@playwright/test";
import { acceptEssentialCookies } from "./helpers";

test.beforeEach(async ({ page }) => acceptEssentialCookies(page));

for (const path of ["/", "/stock/TASI/2222", "/screener", "/ask", "/account", "/subscribe"]) {
  test(`mobile ${path}: no horizontal scroll, bottom nav visible`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("load");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    const nav = page.getByRole("navigation", { name: "التنقل السريع" });
    await expect(nav).toBeVisible();
    await expect(nav.getByRole("link")).toHaveCount(5);
  });
}

test("mobile: bottom nav targets are at least 44px and the ticker does not auto-scroll", async ({ page }) => {
  await page.goto("/market/TASI");
  for (const link of await page.getByRole("navigation", { name: "التنقل السريع" }).getByRole("link").all()) {
    const b = (await link.boundingBox())!;
    expect(b.height).toBeGreaterThanOrEqual(44);
    expect(b.width).toBeGreaterThanOrEqual(44);
  }
  const anims = await page.evaluate(() => document.getAnimations().filter((a) => (a.effect?.getTiming().iterations ?? 1) === Infinity && !(a as CSSAnimation).animationName?.startsWith("sk")).length);
  expect(anims).toBe(0);
});
