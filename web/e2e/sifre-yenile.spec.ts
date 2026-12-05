import { expect, test } from "@playwright/test";
import { randomBytes, randomUUID } from "node:crypto";
import { ADMIN, adminId, resetDb, sql } from "./helpers";

const NEW_PASSWORD = "yepyeni-sifre-98765";

async function resetToken(expiresInMs = 3_600_000) {
  const token = randomBytes(24).toString("base64url");
  await sql`insert into verification (id, identifier, value, expires_at)
            values (${randomUUID()}, ${"reset-password:" + token}, ${await adminId()}, ${new Date(Date.now() + expiresInMs).toISOString()}::timestamptz)`;
  return token;
}

test.beforeEach(async () => {
  await resetDb();
});

test("geçerli link: yeni şifre kaydedilir, eski şifre çalışmaz, link ikinci kez çalışmaz", async ({ page }) => {
  const token = await resetToken();
  await page.goto(`/sifre-yenile?token=${token}`);
  await page.locator("#password").fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Şifreyi kaydet" }).click();
  await page.waitForURL("**/giris?yenilendi=1");
  await expect(page.getByRole("status")).toContainText("Şifren yenilendi");

  const login = (password: string) => page.request.post("/api/auth/sign-in/email", { data: { email: ADMIN.email, password } });
  expect((await login(ADMIN.password)).ok()).toBe(false);
  expect((await login(NEW_PASSWORD)).ok()).toBe(true);

  await page.goto(`/sifre-yenile?token=${token}`);
  await page.locator("#password").fill("baska-bir-sifre-123");
  await page.getByRole("button", { name: "Şifreyi kaydet" }).click();
  await expect(page.getByText("Link geçersiz")).toBeVisible();
});

test("süresi dolmuş ya da eksik link", async ({ page, request }) => {
  expect((await request.get("/sifre-yenile")).status()).toBe(404);
  const token = await resetToken(-1000);
  await page.goto(`/sifre-yenile?token=${token}`);
  await page.locator("#password").fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Şifreyi kaydet" }).click();
  await expect(page.getByText("Link geçersiz")).toBeVisible();
});
