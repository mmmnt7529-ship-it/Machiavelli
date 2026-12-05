import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests. By default they start `next dev` on port 3100 (dev mode
 * returns sign-in links in the response and leaves admin routes open when no
 * ADMIN_TOKEN is set, which the account and payment flows rely on).
 * Point E2E_BASE_URL at a running server to skip that.
 *
 *   npm run e2e
 */
const PORT = 3100;
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: { baseURL, trace: "off", locale: "ar-EG", timezoneId: "Africa/Cairo" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: /mobile\.spec/ },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /mobile\.spec/ },
  ],
  webServer: process.env.E2E_BASE_URL ? undefined : {
    command: `npx next dev -p ${PORT}`,
    url: baseURL,
    reuseExistingServer: true,
    timeout: 180_000,
    env: { RECEIPTS_DIR: ".data/receipts-e2e" },
  },
});
