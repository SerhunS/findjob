import { expect, test } from "@playwright/test";
import { ADMIN, PASSWORD, insertUser, login, resetDb, sql } from "./helpers";

test.beforeEach(async () => {
  await resetDb();
});

test("admin şifre yenileme linki üretir; link üye şifresini değiştirir", async ({ page, browser }) => {
  await insertUser("uye@test.local", "Üye Bir", "member");
  await login(page, ADMIN.email, ADMIN.password);
  await page.waitForURL("**/ilanlar");
  await page.goto("/admin/kullanicilar");
  await page.getByRole("button", { name: /Şifre yenileme linki.*Üye Bir/ }).click();
  const url = await page.locator("input[id^=reset-]").inputValue();
  expect(url).toMatch(/\/sifre-yenile\?token=/);

  const ctx = await browser.newContext({ baseURL: `http://localhost:${process.env.E2E_PORT ?? 3100}` });
  const p2 = await ctx.newPage();
  await p2.goto(new URL(url).pathname + new URL(url).search);
  await p2.locator("#password").fill("uyenin-yeni-sifresi-1");
  await p2.getByRole("button", { name: "Şifreyi kaydet" }).click();
  await p2.waitForURL("**/giris?yenilendi=1");
  expect((await p2.request.post("/api/auth/sign-in/email", { data: { email: "uye@test.local", password: "uyenin-yeni-sifresi-1" } })).ok()).toBe(true);
  expect((await p2.request.post("/api/auth/sign-in/email", { data: { email: "uye@test.local", password: PASSWORD } })).ok()).toBe(false);
  await ctx.close();
});

test("admin üyeyi siler; admin satırında sil yok; oylar anonim kalır", async ({ page }) => {
  const id = await insertUser("uye@test.local", "Üye Bir", "member");
  await sql`insert into vote (id, user_id, target_type, target_id, value) values ('v1', ${id}, 'company', 'c1', 'ok')`;
  await login(page, ADMIN.email, ADMIN.password);
  await page.waitForURL("**/ilanlar");
  await page.goto("/admin/kullanicilar");
  await expect(page.getByRole("button", { name: /Sil.*Test Admin/ })).toHaveCount(0);
  await page.getByRole("button", { name: /Sil.*Üye Bir/ }).click();
  await page.getByRole("button", { name: "Kullanıcıyı sil" }).click();
  await expect(page.getByRole("cell", { name: "Üye Bir" })).toHaveCount(0);
  expect(await sql`select 1 from "user" where id = ${id}`).toHaveLength(0);
  const [v] = await sql`select user_id from vote where id = 'v1'`;
  expect(v.user_id).toBeNull();
});

test("admin rol verir ve geri alır; kendi rolü kilitli; yeni admin paneli açar", async ({ page, browser }) => {
  const id = await insertUser("uye@test.local", "Üye Bir", "member");
  await login(page, ADMIN.email, ADMIN.password);
  await page.waitForURL("**/ilanlar");
  await page.goto("/admin/kullanicilar");
  await expect(page.getByLabel("Test Admin rolü")).toBeDisabled();
  page.once("dialog", (d) => d.accept());
  await page.getByLabel("Üye Bir rolü").selectOption("admin");
  await expect.poll(async () => (await sql`select role from "user" where id = ${id}`)[0].role).toBe("admin");

  const ctx = await browser.newContext({ baseURL: `http://localhost:${process.env.E2E_PORT ?? 3100}` });
  const p2 = await ctx.newPage();
  await login(p2, "uye@test.local", PASSWORD);
  await p2.waitForURL("**/ilanlar");
  await p2.goto("/admin/kullanicilar");
  await expect(p2).toHaveURL(/\/admin\/kullanicilar/);
  await ctx.close();

  await page.getByLabel("Üye Bir rolü").selectOption("member");
  await expect.poll(async () => (await sql`select role from "user" where id = ${id}`)[0].role).toBe("member");
});
