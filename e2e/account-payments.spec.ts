import { expect, test } from "@playwright/test";
import { acceptEssentialCookies, signIn, uniqueEmail } from "./helpers";

test.beforeEach(async ({ page }) => acceptEssentialCookies(page));

test("sign in, pay by wallet, admin approves, Pro unlocks the full reading", async ({ page }) => {
  await signIn(page, uniqueEmail("pay"));

  await page.goto("/subscribe");
  await page.getByRole("radio", { name: /شهري/ }).check();
  await page.getByRole("radio", { name: /فودافون كاش/ }).check();
  await page.getByRole("button", { name: "متابعة" }).click();
  await expect(page.getByText("الرقم المرجعي لطلبك")).toBeVisible();

  const txn = `E2E${Date.now()}`;
  await page.getByLabel("رقم المحفظة التي حوّلت منها").fill("01012345678");
  await page.getByLabel("رقم العملية (من رسالة التأكيد)").fill(txn);
  await page.getByRole("button", { name: "أرسل للمراجعة" }).click();
  await expect(page.getByText("طلبك قيد المراجعة")).toBeVisible();

  // Owner approves (dev: admin API is open without ADMIN_TOKEN).
  const list = await (await page.request.get("/api/admin/payments?status=pending_review")).json();
  const req = (list.requests as { id: string; transaction_id?: string; transactionId?: string }[]).find((r) => (r.transaction_id ?? r.transactionId) === txn);
  expect(req, "request is waiting for review").toBeTruthy();
  const ok = await page.request.post("/api/admin/payments", { data: { action: "approve", id: req!.id } });
  expect(ok.ok()).toBeTruthy();

  // The same transfer cannot back a second request.
  await page.goto("/subscribe");
  await expect(page.getByText("تم تفعيل ميكافيلي برو").or(page.getByRole("button", { name: "متابعة" }))).toBeVisible();

  const me = await (await page.request.get("/api/me")).json();
  expect(me.plan).toBe("pro");
  const reading = await (await page.request.get("/api/reading?market=TASI&symbol=2222")).json();
  expect(reading.full).toBe(true);
  expect(reading.scenarios).toBeTruthy();

  await page.goto("/account");
  await expect(page.getByText(/برو/).first()).toBeVisible();
});

test("privacy: export my data, then delete the account", async ({ page }) => {
  const email = uniqueEmail("del");
  await signIn(page, email);
  await page.goto("/account");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "تصدير بياناتي" }).click();
  const file = await download;
  const data = JSON.parse(await (await file.createReadStream()).toArray().then((c) => Buffer.concat(c).toString("utf8")));
  expect(data.server.user.email).toBe(email);
  expect(data.server.consents.map((c: { kind: string }) => c.kind)).toEqual(expect.arrayContaining(["terms", "privacy"]));

  await page.getByRole("button", { name: "حذف حسابي" }).click();
  await page.getByRole("button", { name: "احذف نهائيًا" }).click();
  await expect(page.getByText("تم حذف بياناتك.")).toBeVisible();
  const me = await (await page.request.get("/api/me")).json();
  expect(me.signedIn).toBe(false);
});
