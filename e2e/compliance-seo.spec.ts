import { expect, test } from "@playwright/test";

test("cookie banner: essential only is remembered", async ({ page }) => {
  await page.goto("/legal/terms");
  const banner = page.getByRole("region", { name: "ملفات تعريف الارتباط" });
  await expect(banner).toBeVisible();
  await banner.getByRole("button", { name: "الأساسية فقط" }).click();
  await expect(banner).toBeHidden();
  await page.reload();
  await expect(page.getByRole("region", { name: "ملفات تعريف الارتباط" })).toBeHidden();
  const c = JSON.parse((await page.evaluate(() => localStorage.getItem("mb.consent")))!);
  expect(c.ads).toBe(false);
});

test("legal pages exist in both languages", async ({ request }) => {
  for (const d of ["terms", "privacy", "disclaimer", "data-sources", "cookies"]) {
    expect((await request.get(`/legal/${d}`)).status()).toBe(200);
    expect((await request.get(`/en/legal/${d}`)).status()).toBe(200);
  }
});

test("robots, sitemap, canonical and hreflang", async ({ request, page }) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /admin");
  expect(robots).toMatch(/Sitemap: .*\/sitemap\.xml/);
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/stock/TASI/2222</loc>");
  expect(sitemap).toContain("/en/stock/TASI/2222</loc>");
  expect(sitemap).toContain('hreflang="en"');
  await page.goto("/stock/TASI/2222");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/stock\/TASI\/2222$/);
  await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute("href", /\/en\/stock\/TASI\/2222$/);
  const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').first().textContent())!);
  expect(ld[0]["@type"]).toBe("Corporation");
});

test("PWA: manifest and service worker are served correctly", async ({ request }) => {
  const m = await (await request.get("/manifest.webmanifest")).json();
  expect(m.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  expect(m.icons.some((i: { purpose?: string }) => i.purpose === "maskable")).toBe(true);
  const sw = await request.get("/sw.js");
  expect(sw.headers()["cache-control"]).toContain("no-cache");
  expect(await sw.text()).toContain("offline");
});

test("the AI answer never contains a banned phrase (guard on the stream)", async ({ request }) => {
  const r = await request.post("/api/ask", { data: { messages: [{ role: "user", content: "أشتري التجاري الدولي ولا لأ؟" }] } });
  const text = (await r.text()).split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((e) => e.type === "text").map((e) => e.delta).join("");
  expect(text).not.toMatch(/(^|\s)(اشتري|بيعوا|اشترِ)(\s|$)/);
  expect(text).not.toMatch(/ربح مضمون|strong buy/i);
});
