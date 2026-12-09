import { expect, settled, settleGoto, test } from "./fixtures";
import type { Browser, Page } from "@playwright/test";
import { ADMIN, PASSWORD, insertUser, login, resetDb, sql } from "./helpers";

// Ağ yok: sunucu VERIFY_FIXTURES=1 ile lib/fixtures/verify içindeki sahte sayfaları okur.
let jobOpen: string, jobGone: string, companyId: string;
const MEMBER = "uye@test.local";

test.beforeEach(async () => {
  await resetDb();
  await insertUser(MEMBER, "Üye Bir", "member");
  companyId = "c-acme";
  jobOpen = "j-open";
  jobGone = "j-gone";
  await sql`insert into company (id, name, normalized_name) values (${companyId}, 'Acme Corp', 'acme')`;
  await sql`insert into job (id, source, external_id, url, title, company_id, company_name, description, fields) values
    (${jobOpen}, 'greenhouse:acme', '111', 'https://boards.greenhouse.io/acme/jobs/111', 'Backend Developer', ${companyId}, 'Acme Corp', 'Başvuru için kariyer@acme.com adresine yazın.', '{backend}'::text[]),
    (${jobGone}, 'greenhouse:acme', '222', 'https://boards.greenhouse.io/acme/jobs/222', 'Eski Pozisyon', ${companyId}, 'Acme Corp', null, '{}'::text[])`;
});

async function as(browser: Browser, email: string, password = PASSWORD): Promise<Page> {
  const ctx = await browser.newContext({ baseURL: `http://localhost:${process.env.E2E_PORT ?? 3100}`, locale: "tr-TR", timezoneId: "Europe/Istanbul", viewport: { width: 1280, height: 800 } });
  const page = settleGoto(await ctx.newPage());
  await login(page, email, password);
  await page.waitForURL("**/ilanlar");
  return page;
}

test("ilan doğrulama: kanıtlar, e-posta, başvuru yöntemi; kapanmış ilan işaretlenir", async ({ browser }) => {
  const page = await as(browser, ADMIN.email, ADMIN.password);
  await page.goto(`/ilanlar/${jobOpen}#dogrula`);
  const panel = page.locator("#dogrula");
  await expect(panel).toContainText("Henüz doğrulanmadı");
  await panel.getByRole("button", { name: "Doğrula", exact: true }).click();
  await expect(panel.getByText(/kanıt bulundu/)).toBeVisible({ timeout: 20_000 });
  await expect(panel.getByTestId("ilan-durumu")).toHaveText("Açık");
  await expect(panel).toContainText("E-posta ile");
  await expect(panel.getByRole("link", { name: "kariyer@acme.com" })).toBeVisible();
  await expect(panel.getByRole("link", { name: "https://acme.com", exact: true })).toBeVisible();
  await expect(panel.getByRole("link", { name: "https://acme.com/careers" })).toBeVisible();
  await expect(panel.getByRole("link", { name: "https://boards.greenhouse.io/acme" })).toBeVisible();
  await expect(panel).toContainText("ik@acme.com");
  await expect(panel).toContainText("info@acme.com");
  await expect(panel).not.toContainText("noreply");
  await expect(panel).not.toContainText("logo@2x");
  await expect(panel.locator("time").first()).toBeVisible();
  const [j] = await sql`select apply_method, apply_email, closed_at from job where id = ${jobOpen}`;
  expect([j.apply_method, j.apply_email, j.closed_at]).toEqual(["email", "kariyer@acme.com", null]);
  const [{ n }] = await sql`select count(*)::int as n from company_evidence where company_id = ${companyId} and verified_at is not null`;
  expect(n).toBeGreaterThanOrEqual(6);
  await page.screenshot({ path: "../docs/screens/g2/ilan-dogrulama.png", fullPage: true });

  await page.goto(`/ilanlar/${jobGone}#dogrula`);
  await page.locator("#dogrula").getByRole("button", { name: "Doğrula", exact: true }).click();
  await expect(page.getByTestId("ilan-durumu")).toContainText("Kapandı", { timeout: 20_000 });
  const [g] = await sql`select closed_at, apply_method from job where id = ${jobGone}`;
  expect(g.closed_at).not.toBeNull();
  expect(g.apply_method).toBe("ats");
});

test("24 saat sınırı: üye önbellek görür, yönetici yeniden çalıştırır", async ({ browser }) => {
  const admin = await as(browser, ADMIN.email, ADMIN.password);
  await admin.goto(`/ilanlar/${jobOpen}`);
  await admin.getByRole("button", { name: "Doğrula", exact: true }).click();
  await expect(admin.getByText(/kanıt bulundu/)).toBeVisible({ timeout: 20_000 });
  const [a] = await sql`select verified_at from job where id = ${jobOpen}`;

  const uye = await as(browser, MEMBER);
  await uye.goto(`/ilanlar/${jobOpen}`);
  await uye.getByRole("button", { name: "Doğrula", exact: true }).click();
  await expect(uye.getByText("Son 24 saatte doğrulandı")).toBeVisible({ timeout: 20_000 });
  expect(String((await sql`select verified_at from job where id = ${jobOpen}`)[0].verified_at)).toBe(String(a.verified_at));

  await admin.getByRole("button", { name: "Doğrula", exact: true }).click();
  await expect(admin.getByText(/kanıt bulundu/)).toBeVisible({ timeout: 20_000 });
  await expect.poll(async () => new Date((await sql`select verified_at from job where id = ${jobOpen}`)[0].verified_at).getTime()).toBeGreaterThan(new Date(a.verified_at).getTime());
});

test("firma doğrulama + ortak oylar: doğru + yanlış = Tartışmalı; yalnızca yönetici oy verenleri görür", async ({ browser }) => {
  const admin = await as(browser, ADMIN.email, ADMIN.password);
  const uye = await as(browser, MEMBER);
  await admin.goto(`/firmalar/${companyId}#dogrula`);
  await settled(admin);
  await admin.getByRole("button", { name: "Doğrula", exact: true }).click();
  await expect(admin.getByRole("link", { name: "https://acme.com", exact: true }).first()).toBeVisible({ timeout: 20_000 });
  await expect(admin.getByTestId("dogrulama-durum")).toHaveText("Doğrulanmadı");

  await admin.getByRole("button", { name: /Bilgiler doğru/ }).click();
  await expect(admin.getByTestId("dogrulama-durum")).toHaveText("Doğrulandı");
  await uye.goto(`/firmalar/${companyId}`);
  await settled(uye);
  await expect(uye.getByTestId("dogrulama-durum")).toHaveText("Doğrulandı"); // oy herkes için ortak
  await uye.getByRole("button", { name: "Bilgiler yanlış" }).click();
  await expect(uye.getByTestId("dogrulama-durum")).toHaveText("Tartışmalı");

  await admin.reload();
  await settled(admin);
  await expect(admin.getByTestId("oy-verenler")).toContainText("Üye Bir: yanlış");
  await expect(admin.getByTestId("oy-verenler")).toContainText("Test Admin: doğru");
  await expect(uye.getByTestId("oy-verenler")).toHaveCount(0);

  await uye.getByRole("button", { name: "Bilgiler yanlış" }).click(); // aynı düğme oyu geri alır
  await expect(uye.getByTestId("dogrulama-durum")).toHaveText("Doğrulandı");

  await sql`update job set seniority = 'junior', fields = '{backend}'::text[], last_seen_at = now() where id = ${jobOpen}`; // firmalar profil süzgecini (junior + backend) uygular
  await admin.goto("/firmalar");
  await settled(admin);
  const card = admin.getByTestId("company-card").filter({ hasText: "Acme" });
  await expect(card.getByTestId("firma-dogrulama")).toHaveText("Doğrulandı");
  await expect(card).toContainText("1 açık ilan"); // alanı boş "Eski Pozisyon" meslek dışı: sayılmaz
  await expect(card.getByRole("link", { name: "Backend Developer" })).toBeVisible();
});

test("'Bana uygun değil' yalnızca oy verenin listesini etkiler", async ({ browser }) => {
  const admin = await as(browser, ADMIN.email, ADMIN.password);
  const uye = await as(browser, MEMBER);
  await uye.goto(`/ilanlar/${jobOpen}#dogrula`);
  await settled(uye);
  await uye.locator("#dogrula").getByRole("button", { name: "Bana uygun değil" }).click();
  await expect(uye.locator("#dogrula").getByRole("button", { name: "Bana uygun değil" })).toHaveAttribute("aria-pressed", "true");
  await uye.goto("/ilanlar?sekme=tumu&f=1&belirsiz=1");
  await settled(uye);
  await expect(uye.getByTestId("job-card").filter({ hasText: "Backend Developer" })).toHaveCount(0);
  await admin.goto("/ilanlar?sekme=tumu&f=1&belirsiz=1");
  await settled(admin);
  await expect(admin.getByTestId("job-card").filter({ hasText: "Backend Developer" })).toHaveCount(1);
  await admin.goto(`/ilanlar/${jobOpen}#dogrula`);
  await settled(admin);
  await expect(admin.getByTestId("dogrulama-durum")).toHaveText("Doğrulanmadı"); // gizleme ortak durumu etkilemez
});
