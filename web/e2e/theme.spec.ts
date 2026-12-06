import { expect, test } from "@playwright/test";
import { PASSWORD, insertUser, login, resetDb, sql } from "./helpers";

const base = () => `http://localhost:${process.env.E2E_PORT ?? 3100}`;
const bodyBg = (page: import("@playwright/test").Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test.beforeEach(async () => {
  await resetDb();
  await insertUser("ada@test.local", "Ada Yılmaz", "member");
});

test("varsayılan koyu (açık sistem tercihinde bile); düğme açığa geçirir, seçim yenilemede kalır, logo yazısı açıkta koyu", async ({ browser }) => {
  const ctx = await browser.newContext({ colorScheme: "light", baseURL: base() });
  const page = await ctx.newPage();
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/dark/);
  expect(await bodyBg(page)).toBe("rgb(10, 10, 11)");
  await page.getByRole("button", { name: "Açık temaya geç" }).click();
  await expect(page.locator("html")).toHaveClass(/light/);
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await page.waitForTimeout(400);
  expect(await bodyBg(page)).toBe("rgb(255, 255, 255)");
  const logo = page.getByRole("link", { name: "findjob ana sayfa" }).first();
  expect(await logo.evaluate((el) => getComputedStyle(el).color)).toBe("rgb(10, 10, 11)");
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/light/);
  await page.getByRole("button", { name: "Koyu temaya geç" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await ctx.close();
});

test("düğme sağ üstte: pazarlama ve giriş sayfasında", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const path of ["/", "/giris"]) {
    await page.goto(path);
    const box = await page.getByRole("button", { name: /temaya geç/ }).boundingBox();
    expect(box!.x).toBeGreaterThan(1280 * 0.8);
    expect(box!.y).toBeLessThan(120);
  }
});

test("uygulama sayfalarında sağ üstte; seçim profile yazılır ve yerel seçim yokken girişte uygulanır", async ({ page, browser }) => {
  await login(page, "ada@test.local", PASSWORD);
  await page.waitForURL("**/ilanlar");
  const t = page.getByRole("button", { name: "Açık temaya geç" });
  const box = await t.boundingBox();
  expect(box!.x).toBeGreaterThan(1280 * 0.8);
  expect(box!.y).toBeLessThan(80);
  await t.click();
  await expect(page.locator("html")).toHaveClass(/light/);
  await expect.poll(async () => (await sql`select theme from profile where user_id = (select id from "user" where email = 'ada@test.local')`)[0].theme).toBe("light");
  // Temiz tarayıcı (yerel seçim yok): giriş yapınca profildeki tercih uygulanır.
  const ctx = await browser.newContext({ baseURL: base() });
  const p2 = await ctx.newPage();
  await login(p2, "ada@test.local", PASSWORD);
  await p2.waitForURL("**/ilanlar");
  await expect(p2.locator("html")).toHaveClass(/light/);
  await p2.waitForTimeout(400);
  expect(await bodyBg(p2)).toBe("rgb(255, 255, 255)");
  await ctx.close();
});

test("birincil düğme yeşil token (#1DB954) iki temada", async ({ page }) => {
  await page.goto("/giris");
  const btn = page.getByRole("button", { name: /Giriş yap/ }).first();
  expect(await btn.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(29, 185, 84)");
  await page.getByRole("button", { name: "Açık temaya geç" }).click();
  await page.waitForTimeout(400);
  expect(await btn.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(29, 185, 84)");
});

test("metin bağlantısı yeşil (koyuda #3DD68C, açıkta #15803D)", async ({ page }) => {
  await page.goto("/giris");
  const link = page.getByRole("link", { name: "KVKK aydınlatma metni" });
  expect(await link.evaluate((el) => getComputedStyle(el).color)).toBe("rgb(61, 214, 140)");
  await page.getByRole("button", { name: "Açık temaya geç" }).click();
  await page.waitForTimeout(400);
  expect(await link.evaluate((el) => getComputedStyle(el).color)).toBe("rgb(21, 128, 61)");
});
