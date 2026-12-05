import { expect, test } from "@playwright/test";
import { PASSWORD, insertUser, login, resetDb } from "./helpers";

test.beforeEach(async () => {
  await resetDb();
});

test("girişsiz ana sayfa 'Giriş yap' gösterir", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("İşi sen seç");
  await expect(page.getByRole("link", { name: "Giriş yap" }).first()).toHaveAttribute("href", "/giris");
  await expect(page.getByRole("link", { name: "Panele git" })).toHaveCount(0);
});

test("giriş yapmış kullanıcı ana sayfayı görür; logo /ilanlar'dan ana sayfaya gider", async ({ page }) => {
  await insertUser("ayse@test.local", "Ayşe Yılmaz", "member");
  await login(page, "ayse@test.local", PASSWORD);
  await page.waitForURL("**/ilanlar");
  await page.getByRole("link", { name: "findjob ana sayfa" }).first().click();
  await page.waitForURL((u) => u.pathname === "/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("İşi sen seç");
  const go = page.getByRole("link", { name: "Panele git" }).first();
  await expect(go).toHaveAttribute("href", "/ilanlar");
  await go.click();
  await page.waitForURL("**/ilanlar");
});
