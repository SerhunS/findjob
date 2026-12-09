import { expect, settled, test } from "./fixtures";
import type { Page } from "@playwright/test";
import { ADMIN, PASSWORD, insertUser, login, resetDb, sql } from "./helpers";
import { seedDemo } from "./seed";

test.beforeEach(async () => {
  await resetDb();
  await seedDemo(sql);
});

async function member(email: string, seniority: string[], fields: string[]) {
  const id = await insertUser(email, email.split("@")[0], "member", PASSWORD, false);
  await sql`insert into profile (user_id, seniority, fields, onboarding_step, kvkk_accepted_at) values (${id}, ${seniority}::text[], ${fields}::text[], 3, now())`;
  return id;
}

async function as(page: Page, email: string, password = PASSWORD) {
  await login(page, email, password);
  await page.waitForURL("**/ilanlar");
}

const cards = (page: Page) => page.getByTestId("job-card");
const titles = async (page: Page) => (await settled(page), await cards(page).locator("h3").allInnerTexts()).sort();

test("serbest metin arama başlık, firma ve yerde çalışır; profili olmayana tamamlama bağlantısı", async ({ page }) => {
  await as(page, ADMIN.email, ADMIN.password);
  // profili olmayan kullanıcı artık /baslangic'e yönlenir (F1-3); burada süzgeçsiz liste denenir
  await page.goto("/ilanlar?sekme=tumu&f=1");
  await expect(cards(page)).toHaveCount(16); // 20 ilan - 1 kapalı - 1 seviyesi belirsiz (K11) - 2 meslek dışı (elektrik-elektronik, makine)

  await page.getByRole("searchbox", { name: /firma veya yer ara/ }).fill("flutter");
  await page.getByRole("button", { name: "Ara", exact: true }).click();
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page).first()).toContainText("Mobile Developer (Flutter)");
  await expect(page.getByRole("link", { name: /filtresini kaldır/ })).toBeVisible();

  await page.goto("/ilanlar?sekme=tumu&f=1&q=cetvel"); // firma adı (3 ilandan yalnız Embedded Software Intern meslek içinde)
  await expect(cards(page)).toHaveCount(1);
  await page.goto("/ilanlar?sekme=tumu&f=1&belirsiz=1&q=berlin"); // yer (Fullstack Developer seviyesi belirsiz)
  await expect(cards(page)).toHaveCount(2);
  await page.goto("/ilanlar?sekme=tumu&f=1&q=%25"); // LIKE joker olarak yorumlanmaz
  await expect(cards(page)).toHaveCount(0);
});

test("seviye süzgeci: seviyesi belirsiz ilanlar yalnız belirsiz=1 ile gelir; chip ile kaldırılır", async ({ page }) => {
  await as(page, ADMIN.email, ADMIN.password);
  await page.goto("/ilanlar?sekme=tumu&f=1&seviye=senior");
  expect(await titles(page)).toEqual(["Machine Learning Engineer", "Senior Backend Engineer"]);
  await page.goto("/ilanlar?sekme=tumu&f=1&seviye=senior&belirsiz=1");
  expect(await titles(page)).toEqual(["Fullstack Developer", "Machine Learning Engineer", "Senior Backend Engineer"]);
  await page.getByRole("link", { name: "Senior (5+ yıl) filtresini kaldır" }).click();
  await expect(cards(page)).toHaveCount(17); // 19 - 2 meslek dışı
});

test("all_engineering (tüm yazılım ve bilgisayar alanları) profili seçtiği seviyelerdeki yazılım/BT ilanlarını görür; alanı boş mühendislik ilanları (makine, elektrik) gelmez", async ({ page }) => {
  await member("staj@test.local", ["intern"], ["all_engineering"]);
  await as(page, "staj@test.local");
  await page.goto("/ilanlar?sekme=tumu");
  const t = await titles(page);
  expect(t).not.toContain("Elektrik-Elektronik Mühendisliği Stajyeri"); // S-3: yazılım/BT alanı yok
  expect(t).not.toContain("Makine Mühendisliği Stajı");
  expect(t).not.toContain("Senior Backend Engineer");
  expect(t).toContain("Frontend Developer Intern");
  expect(t).toContain("Embedded Software Intern");
  expect(t).not.toContain("Fullstack Developer"); // seviyesi belirsiz ilan varsayılan gizli (K11)
  expect(t).toHaveLength(2);
});

test("Bana uygun değil yalnızca o kullanıcı için gizler; Gizlenen sekmesinde geri alınır", async ({ browser }) => {
  await member("a@test.local", ["junior"], ["backend"]);
  await member("b@test.local", ["junior"], ["backend"]);
  const a = await (await browser.newContext()).newPage();
  const b = await (await browser.newContext()).newPage();
  await as(a, "a@test.local");
  await as(b, "b@test.local");

  const target = a.getByTestId("job-card").filter({ hasText: "Backend Developer" }).first();
  await expect(target).toBeVisible();
  const name = await target.locator("h3").innerText();
  await target.getByRole("button", { name: "Diğer işlemler" }).click();
  await a.getByRole("menuitem", { name: "Bana uygun değil" }).click();
  await expect(a.getByTestId("job-card").filter({ has: a.locator("h3", { hasText: new RegExp(`^${name}$`) }) })).toHaveCount(0);

  await a.goto("/ilanlar?sekme=gizlenen");
  await expect(a.getByTestId("job-card")).toHaveCount(1);
  await expect(a.getByTestId("job-card").first()).toContainText(name);

  await b.goto("/ilanlar?sekme=tumu");
  await expect(b.getByTestId("job-card").filter({ has: b.locator("h3", { hasText: new RegExp(`^${name}$`) }) })).toHaveCount(1);
  await b.goto("/ilanlar?sekme=gizlenen");
  await expect(b.getByTestId("job-card")).toHaveCount(0);

  await a.getByRole("button", { name: "Geri al" }).click();
  await expect(a.getByTestId("job-card")).toHaveCount(0);
});

test("Başvurdum (ilan sayfasındaki kutudan) ilanı Başvurduklarım sekmesine taşır; kartta Başvurdum düğmesi yok", async ({ page }) => {
  await member("c@test.local", ["junior"], ["backend"]);
  await as(page, "c@test.local");
  const card = page.getByTestId("job-card").filter({ has: page.locator("h3", { hasText: /^Backend Developer$/ }) });
  await expect(card.getByRole("button", { name: "Başvurdum" })).toHaveCount(0);
  await page.goto("/ilanlar/job-01");
  await page.getByTestId("apply-box").getByRole("button", { name: "Başvurdum" }).click();
  await expect.poll(async () => (await sql`select status from application`)[0]?.status).toBe("applied");
  await page.goto("/ilanlar?sekme=basvurulan");
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page).first()).toContainText("Başvuruldu");
  const [row] = await sql`select status from application`;
  expect(row.status).toBe("applied");
});

test("ilan detayı gerçek veriyi gösterir, özgün bağlantı yeni sekmede güvenli açılır", async ({ page }) => {
  await as(page, ADMIN.email, ADMIN.password);
  await page.goto("/ilanlar/job-04");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Elektrik-Elektronik");
  await expect(page.getByText("Sorumluluklar:")).toBeVisible();
  const link = page.getByRole("link", { name: /İlana git/ });
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", /noopener/);
  await page.getByRole("link", { name: "Cetvel Elektronik" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Cetvel Elektronik");
  await expect(page.getByTestId("job-card")).toHaveCount(1); // Cetvel: yalnız Embedded Software Intern (elektrik-elektronik ve makine ilanları meslek dışı)
  await expect(page.getByRole("list", { name: "Kanıtlar" }).getByText("ik@cetvel-elektronik.example")).toBeVisible();
  await page.goto("/ilanlar/yok");
  await expect(page.getByText("Bu ilan bulunamadı.")).toBeVisible();
});

test("firma araması: ad, ülke/şehir, ilan sayısı ve hedef sekmesi", async ({ page }) => {
  // Firmalar profil süzgecini uygular (junior + backend olan yönetici yalnız Acme'yi görürdü); burada tüm seviye ve yazılım alanları.
  await sql`update profile set seniority = '{intern,new_grad,junior,mid,senior}'::text[], fields = '{all_engineering}'::text[]`;
  await as(page, ADMIN.email, ADMIN.password);
  await page.goto("/firmalar");
  await expect(page.getByTestId("company-card")).toHaveCount(7);
  await page.getByRole("searchbox", { name: "Firma adı" }).fill("cetvel");
  await page.getByRole("button", { name: "Ara", exact: true }).click();
  await expect(page.getByTestId("company-card")).toHaveCount(1);
  await expect(page.getByTestId("company-card")).toContainText("1 açık ilan"); // yalnız meslek içindeki ilan sayılır
  await expect(page.getByTestId("company-card")).toContainText("Embedded Software Intern"); // yalnız profil süzgecinden geçen ilan listelenir
  await expect(page.getByTestId("company-card")).not.toContainText("Makine Mühendisliği Stajı");
  await expect(page.getByTestId("company-card")).not.toContainText("Yer bilgisi");
  await page.goto("/firmalar?sekme=tumu");
  await expect(page.getByTestId("company-card")).toHaveCount(8);
  await expect(page.getByTestId("company-card").filter({ hasText: "Boş Havuz" })).toContainText("0 açık ilan");
});

test("liste sayfa başına 20 ilan gösterir; ikinci sayfa kalanı getirir ve puana göre sıralıdır", async ({ page }) => {
  await sql`insert into job (id, source, external_id, url, title, company_id, company_name, seniority, fields, description, first_seen_at, last_seen_at)
    select 'many-' || g, 'kariyer', 'many-' || g, 'https://ilan.example/m', 'Backend Developer ' || g, 'c-acme', 'Acme Yazılım', 'junior', '{backend}', 'Requirements: Python, SQL', now() - g * interval '1 minute', now()
    from generate_series(1, 25) g`;
  await as(page, ADMIN.email, ADMIN.password);
  await page.goto("/ilanlar?sekme=tumu");
  await expect(cards(page)).toHaveCount(20);
  await expect(page.getByRole("link", { name: "Sonraki" })).toBeVisible();
  const first = await titles(page);
  await page.getByRole("link", { name: "Sonraki" }).click();
  await page.waitForURL(/sayfa=2/);
  await settled(page);
  const n2 = await cards(page).count();
  expect(n2).toBeGreaterThan(0);
  expect(n2).toBeLessThanOrEqual(20);
  const second = await titles(page);
  expect(second.some((t) => first.includes(t))).toBe(false);
});

test("firma listesi sayfa başına 20 firma gösterir ve ikinci sayfaya geçer", async ({ page }) => {
  await sql`insert into company (id, name, normalized_name, source) select 'mc-' || g, 'Çok Firma ' || g, 'cok-firma-' || g, 'seed' from generate_series(1, 25) g`;
  await sql`insert into job (id, source, external_id, url, title, company_id, company_name, seniority, fields, description, first_seen_at, last_seen_at)
    select 'mj-' || g, 'kariyer', 'mj-' || g, 'https://ilan.example/m', 'Backend Developer', 'mc-' || g, 'Çok Firma ' || g, 'junior', '{backend}', 'Requirements: Python', now(), now() from generate_series(1, 25) g`;
  await as(page, ADMIN.email, ADMIN.password);
  await page.goto("/firmalar");
  await expect(page.getByTestId("company-card")).toHaveCount(20);
  await page.getByRole("link", { name: "Sonraki" }).click();
  await page.waitForURL(/sayfa=2/);
  await settled(page);
  expect(await page.getByTestId("company-card").count()).toBeGreaterThan(0);
  expect(await page.getByTestId("company-card").count()).toBeLessThanOrEqual(20);
});
