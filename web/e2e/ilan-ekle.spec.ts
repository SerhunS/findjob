import { expect, test } from "@playwright/test";
import { ADMIN, login, resetDb, sql } from "./helpers";

test.beforeEach(async () => {
  await resetDb();
});

const TEXT = "Backend Developer\nAcme Teknoloji · İstanbul, Türkiye\n\nGo ve Postgres ile servis geliştirecek, 3-5 yıl deneyimli bir arkadaş arıyoruz. Takımımız küçük ve hızlı.";

test("metin yapıştır -> önizle -> ekle -> İlanlar'da görünür; aynı bağlantı ikinci kez eklenmez", async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
  await page.waitForURL("**/ilanlar");
  await page.goto("/ilanlar/ekle"); // listede bağlantı yok; rota duruyor
  await page.getByLabel("İlan bağlantısı ve/veya ilan metni").fill(`https://www.linkedin.com/jobs/view/4242/?trackingId=abc\n${TEXT}`);
  await page.getByRole("button", { name: "Önizle" }).click();
  await expect(page.getByRole("textbox", { name: "Unvan" })).toHaveValue("Backend Developer");
  await expect(page.getByRole("textbox", { name: "Firma" })).toHaveValue("Acme Teknoloji");
  await expect(page.getByRole("textbox", { name: "Yer" })).toHaveValue("İstanbul, Türkiye");
  await expect(page.getByLabel("İlan bağlantısı", { exact: true })).toHaveValue("https://www.linkedin.com/jobs/view/4242/");
  await page.getByRole("button", { name: "Ekle", exact: true }).click();
  await page.waitForURL(/\/ilanlar\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "Backend Developer" }).first()).toBeVisible();
  const [j] = await sql`select source, seniority, fields, company_id from job`;
  expect(j.source).toBe("manual:linkedin");
  expect(j.seniority).toBe("mid");
  expect(j.fields).toContain("backend");
  expect(j.company_id).not.toBeNull();

  await page.goto("/ilanlar?sekme=tumu&f=1"); // profil süzgeci (junior) kapalı: ilan "mid"
  await expect(page.getByTestId("job-card").filter({ hasText: "Backend Developer" })).toHaveCount(1);

  // aynı bağlantı
  await page.goto("/ilanlar/ekle");
  await page.getByLabel("İlan bağlantısı ve/veya ilan metni").fill(`https://www.linkedin.com/jobs/view/4242/\n${TEXT}`);
  await page.getByRole("button", { name: "Önizle" }).click();
  await page.getByRole("button", { name: "Ekle", exact: true }).click();
  await expect(page.locator("p[role=alert]")).toContainText("zaten ekli");
  expect((await sql`select 1 from job`).length).toBe(1);
});

test("yalnız metin: bağlantısız ilan eklenir; yalnız yerel bağlantı reddedilir", async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
  await page.waitForURL("**/ilanlar");
  await page.goto("/ilanlar/ekle");
  await page.getByLabel("İlan bağlantısı ve/veya ilan metni").fill("http://127.0.0.1:3000/x");
  await page.getByRole("button", { name: "Önizle" }).click();
  await expect(page.locator("p[role=alert]")).toContainText("kabul edilmedi");
  await page.getByLabel("İlan bağlantısı ve/veya ilan metni").fill(TEXT);
  await page.getByRole("button", { name: "Önizle" }).click();
  await page.getByRole("button", { name: "Ekle", exact: true }).click();
  await page.waitForURL(/\/ilanlar\/[0-9a-f-]{36}$/);
  const [j] = await sql`select source, url from job`;
  expect(j.source).toBe("manual");
  expect(j.url).toMatch(/^manual:/);
});
