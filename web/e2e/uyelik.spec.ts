import { expect, test } from "@playwright/test";
import { ADMIN, adminId, insertUser, login, resetDb, sql } from "./helpers";
import { hashCode } from "../lib/student";

test.beforeEach(async () => {
  await resetDb();
});

test("ana sayfa: Üyelik al modalı; Esc kapatır; geçişler fiyatı değiştirir", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Üyelik al" }).first().click();
  const dlg = page.getByRole("dialog", { name: "Üyelik planları" });
  await expect(dlg).toBeVisible();
  await expect(page.getByTestId("pricing-backdrop")).toBeVisible();
  const box = (await dlg.boundingBox())!;
  expect(box.width).toBeGreaterThan(1280 * 0.55);
  expect(box.width).toBeLessThan(1280 * 0.65);
  const price = dlg.getByTestId("plan-price");
  await expect(price).toContainText("149 TL");
  await dlg.getByRole("button", { name: /3 Aylık/ }).click();
  await expect(price).toContainText("379 TL");
  await expect(dlg).toContainText("aylık ~126 TL");
  await expect(dlg).toContainText("%15 tasarruf");
  await dlg.getByRole("button", { name: "Öğrenci", exact: true }).click();
  await expect(price).toContainText("180 TL");
  await expect(dlg).toContainText("%20 tasarruf");
  await dlg.getByRole("button", { name: "Aylık", exact: true }).click();
  await expect(price).toContainText("75 TL");
  await expect(dlg.getByRole("link", { name: "Öğrenci doğrulaması gerekli" })).toHaveAttribute("href", "/uyelik#ogrenci");
  await expect(dlg.getByRole("button", { name: "Ödeme yakında" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(dlg).toBeHidden();
  await page.getByRole("button", { name: "Üyelik al" }).first().click();
  await page.mouse.click(5, 5); // arka plan
  await expect(dlg).toBeHidden();
});

test("/ilanlar listesinde LinkedIn ilanı ekle bağlantısı yok", async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
  await page.waitForURL("**/ilanlar");
  await expect(page.getByRole("link", { name: "LinkedIn ilanı ekle" })).toHaveCount(0);
});

test("/uyelik: .edu.tr dışı reddedilir; kod doğrulanır; admin listesinde Öğrenci rozeti", async ({ page }) => {
  const id = await adminId();
  await login(page, ADMIN.email, ADMIN.password);
  await page.waitForURL("**/ilanlar");
  await page.goto("/uyelik");
  await page.getByLabel("Okul e-postası").fill("ayse@gmail.com");
  await page.getByRole("button", { name: "Kod gönder" }).click();
  await expect(page.locator("[role=alert]").filter({ hasText: "Okul e-postan .edu.tr ile bitmeli" })).toBeVisible();
  expect((await sql`select 1 from student_verification`).length).toBe(0);

  await page.getByLabel("Okul e-postası").fill(" Ayse@Ogr.Cbu.edu.tr ");
  await page.getByRole("button", { name: "Kod gönder" }).click();
  await expect(page.getByText("yapılandırma eksik")).toBeVisible();
  const [r] = await sql`select email, attempts, code_hash from student_verification where user_id = ${id}`;
  expect(r.email).toBe("ayse@ogr.cbu.edu.tr");
  expect(r.code_hash).toHaveLength(64);

  await sql`update student_verification set code_hash = ${hashCode("123456", id)} where user_id = ${id}`;
  await page.reload();
  await page.getByLabel("6 haneli kod").fill("111111");
  await page.getByRole("button", { name: "Doğrula" }).click();
  await expect(page.getByText("Kod yanlış. 4 hakkın kaldı.")).toBeVisible();
  await page.getByLabel("6 haneli kod").fill("123456");
  await page.getByRole("button", { name: "Doğrula" }).click();
  await expect(page.getByText(/Öğrenci doğrulandı · ayse@ogr\.cbu\.edu\.tr/)).toBeVisible();
  await expect(page.getByText(/Yenileme:/)).toBeVisible();

  await page.goto("/admin/kullanicilar");
  await expect(page.getByText("Öğrenci", { exact: true })).toBeVisible();
});

test("5 yanlış deneme kodu geçersiz kılar; doğrulanmış e-posta tek hesapta; saatte 3 kod", async ({ page }) => {
  const id = await adminId();
  const other = await insertUser("uye@test.local", "Üye", "member");
  await sql`insert into student_verification (user_id, email, verified_at) values (${other}, 'ali@x.edu.tr', now())`;
  await login(page, ADMIN.email, ADMIN.password);
  await page.waitForURL("**/ilanlar");
  await page.goto("/uyelik");
  await page.getByLabel("Okul e-postası").fill("ali@x.edu.tr");
  await page.getByRole("button", { name: "Kod gönder" }).click();
  await expect(page.getByText("başka bir hesapta doğrulanmış")).toBeVisible();

  await page.getByLabel("Okul e-postası").fill("veli@x.edu.tr");
  await page.getByRole("button", { name: "Kod gönder" }).click();
  await expect(page.getByText("yapılandırma eksik")).toBeVisible();
  await sql`update student_verification set code_hash = ${hashCode("123456", id)} where user_id = ${id}`;
  await page.reload();
  for (let i = 0; i < 5; i++) {
    await page.getByLabel("6 haneli kod").fill("000000");
    await page.getByRole("button", { name: "Doğrula" }).click();
    await expect(page.getByText(i < 4 ? `Kod yanlış. ${4 - i} hakkın kaldı.` : "Bu kod geçersiz")).toBeVisible();
  }
  await page.getByLabel("6 haneli kod").fill("123456"); // doğru kod bile artık geçersiz
  await page.getByRole("button", { name: "Doğrula" }).click();
  await expect(page.getByText("Bu kod geçersiz")).toBeVisible();
  const [r] = await sql`select verified_at, attempts from student_verification where user_id = ${id}`;
  expect(r.verified_at).toBeNull();
  expect(r.attempts).toBe(5);

  // 2. gönderim geçer, 3. geçer, 4. engellenir
  for (let i = 0; i < 2; i++) {
    await page.getByRole("button", { name: "Kod gönder" }).click();
    await expect(page.getByText("yapılandırma eksik")).toBeVisible();
  }
  await page.getByRole("button", { name: "Kod gönder" }).click();
  await expect(page.getByText("Saatte en fazla 3 kod")).toBeVisible();
});

test("ana sayfa: üst çubuk kaydırınca sabit kalır; bağlantı çubuğun altında kalmaz", async ({ page }) => {
  await page.goto("/");
  const bar = page.getByRole("banner");
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 2));
  await expect(bar.getByRole("link", { name: "Giriş yap" })).toBeInViewport();
  await expect(bar.getByRole("button", { name: "Üyelik al" })).toBeInViewport();
  await expect((await bar.boundingBox())!.y).toBe(0);
  await bar.getByRole("link", { name: "Nasıl çalışır" }).click();
  await expect.poll(async () => (await page.locator("#nasil").boundingBox())!.y).toBeGreaterThanOrEqual((await bar.boundingBox())!.height - 1);
  await bar.getByRole("button", { name: "Üyelik al" }).click();
  await expect(page.getByRole("dialog", { name: "Üyelik planları" })).toBeVisible();
});
