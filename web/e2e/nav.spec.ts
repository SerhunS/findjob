import { expect, test } from "@playwright/test";
import { ADMIN, PASSWORD, insertUser, login, resetDb } from "./helpers";

test.beforeEach(async () => {
  await resetDb();
  await insertUser("ada@test.local", "Ada Yılmaz", "member");
});

test("kenar çubuğu: numarasız üç öğe, Profil listede yok, ad → /profil, dişli → /profil/hesap", async ({ page }) => {
  await login(page, "ada@test.local", PASSWORD);
  await page.waitForURL("**/ilanlar");
  const rail = page.getByRole("complementary", { name: "Ana gezinme" });
  const items = rail.getByRole("navigation", { name: "Bölümler" }).getByRole("link");
  await expect(items).toHaveText(["İlanlar", "Firmalar", "İlgilendiklerim"]);
  await expect(rail.getByText(/^0[1-4]$/)).toHaveCount(0);
  await expect(rail.getByText("Yönetim")).toHaveCount(0);
  await expect(rail.getByRole("link", { name: "Profil", exact: true })).toHaveCount(0);
  await expect(rail.getByRole("link", { name: "Ada Yılmaz" })).toHaveAttribute("href", "/profil");
  await expect(rail.getByRole("link", { name: "Ayarlar" })).toHaveAttribute("href", "/profil/hesap");
  await expect(rail.getByRole("button", { name: "Çıkış yap" })).toBeVisible();
  await rail.getByRole("link", { name: "Ada Yılmaz" }).click();
  await page.waitForURL("**/profil");
  await rail.getByRole("link", { name: "Ayarlar" }).click();
  await page.waitForURL("**/profil/hesap");
});

test("gezinme hover'ı yeşil; etkin öğede yeşil çizgi", async ({ page }) => {
  await login(page, "ada@test.local", PASSWORD);
  await page.waitForURL("**/ilanlar");
  const rail = page.getByRole("complementary", { name: "Ana gezinme" });
  const firmalar = rail.getByRole("link", { name: "Firmalar" });
  await expect(firmalar).toHaveCSS("color", "rgb(138, 138, 144)");
  await firmalar.hover();
  await expect(firmalar).toHaveCSS("color", "rgb(29, 185, 84)");
  await expect(firmalar.locator("svg")).toHaveCSS("color", "rgb(29, 185, 84)");
  await expect(firmalar).toHaveCSS("background-color", "rgb(16, 35, 26)");
  const active = rail.getByRole("link", { name: "İlanlar" });
  await expect(active).toHaveAttribute("aria-current", "page");
  await expect(active.locator("span[aria-hidden]")).toHaveCSS("background-color", "rgb(29, 185, 84)");
});

test("admin: küçük YÖNETİM grubunda Admin bağlantısı", async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
  await page.waitForURL("**/ilanlar");
  const rail = page.getByRole("complementary", { name: "Ana gezinme" });
  await expect(rail.getByText("Yönetim")).toBeVisible();
  await expect(rail.getByRole("link", { name: "Admin", exact: true })).toHaveAttribute("href", "/admin/davetler");
});

test.describe("mobil", () => {
  test.use({ viewport: { width: 390, height: 800 } });
  test("alt çubuk: Profil sekmesi /profil'e gider", async ({ page }) => {
    await login(page, "ada@test.local", PASSWORD);
    await page.waitForURL("**/ilanlar");
    const nav = page.getByRole("navigation", { name: "Ana gezinme" }).last();
    await expect(nav.getByRole("link")).toHaveText(["İlanlar", "Firmalar", "İlgilendiklerim", /Profil$/]);
    await nav.getByRole("link", { name: "Profil" }).click();
    await page.waitForURL("**/profil");
  });
});
