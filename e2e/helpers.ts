import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, type Page } from "@playwright/test";

const AXE = readFileSync(path.join(process.cwd(), "node_modules/axe-core/axe.min.js"), "utf8");

/** Hides the cookie banner (its own test covers it). */
export async function acceptEssentialCookies(page: Page) {
  await page.addInitScript(() => localStorage.setItem("mb.consent", JSON.stringify({ v: "2026-12-01", ads: false, at: new Date().toISOString() })));
}

/** Third-party widgets may be unreachable in CI; only our own errors count. */
export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

export async function axeViolations(page: Page, impacts = ["serious", "critical"]) {
  await page.addScriptTag({ content: AXE });
  const v = await page.evaluate(async () => (await (window as unknown as { axe: { run: (d: Document, o: object) => Promise<{ violations: { id: string; impact: string; nodes: { target: string[] }[] }[] }> } })
    .axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa"] })).violations);
  return v.filter((x) => impacts.includes(x.impact)).map((x) => `${x.id}: ${x.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`);
}

/** Signs in through the magic-link flow (dev mode returns the link). */
export async function signIn(page: Page, email: string) {
  const res = await page.request.post("/api/auth/email", { data: { email } });
  expect(res.ok()).toBeTruthy();
  const { devLink } = await res.json();
  expect(devLink, "dev server returns the sign-in link").toBeTruthy();
  await page.goto(new URL(devLink).pathname + new URL(devLink).search);
  await page.getByRole("button").filter({ hasText: /أكمل الدخول|Complete sign-in|Sign in/ }).first().click();
  await expect.poll(async () => (await (await page.request.get("/api/me")).json()).signedIn).toBe(true);
}

export const uniqueEmail = (tag: string) => `e2e-${tag}-${Date.now()}-${Math.floor(Math.random() * 1e4)}@example.com`;
