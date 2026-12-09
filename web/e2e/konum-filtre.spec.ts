import { expect, settled, test } from "./fixtures";
import type { Page } from "@playwright/test";
import { ADMIN, PASSWORD, insertUser, login, resetDb, sql } from "./helpers";
import { seedDemo } from "./seed";

test.beforeEach(async () => {
  await resetDb();
  await seedDemo(sql);
});

async function member(email: string, locations: string[], remoteOk = true) {
  const id = await insertUser(email, email.split("@")[0], "member", PASSWORD, false);
  await sql`insert into profile (user_id, seniority, fields, locations, remote_ok, onboarding_step, kvkk_accepted_at) values (${id}, '{intern,new_grad,junior,mid,senior}'::text[], '{backend,frontend,fullstack,devops,data}'::text[], ${locations}::text[], ${remoteOk}, 3, now())`;
}
const cards = (page: Page) => page.getByTestId("job-card");
const titles = async (page: Page) => (await settled(page), await cards(page).locator("h3").allInnerTexts()).sort();
async function asAdmin(page: Page) {
  await login(page, ADMIN.email, ADMIN.password);
  await page.waitForURL("**/ilanlar");
}

// Seviyesi belirsiz tohum ilanları (K11 varsayılan gizler) konum süzgecinden bağımsız görünsün diye belirsiz=1.
test("İzmir filtresi yalnızca yerleri İzmir olan ilanları getirir (uzaktan ve Türkiye geneli gelmez)", async ({ page }) => {
  await sql`insert into job (id, source, external_id, url, title, places, country_codes, all_turkey, fields) values ('job-tg', 'kariyer.net', 'tg', 'https://ilan.example/tg', 'Türkiye Geneli Saha Mühendisi', '{}', '{TR}', true, '{backend}')`;
  await asAdmin(page);
  await page.goto("/ilanlar?belirsiz=1&sekme=tumu&f=1&yer=TR-35");
  expect(await titles(page)).toEqual(["Data Analyst"]); // Makine Mühendisliği Stajı meslek dışı
  await expect(page.getByRole("link", { name: "İzmir, Turkey filtresini kaldır" })).toBeVisible();
  // ülke kodu ("Türkiye (tümü)") Türkiye geneli ilanı da kapsar
  await page.goto("/ilanlar?belirsiz=1&sekme=tumu&f=1&yer=TR");
  expect(await titles(page)).toContain("Türkiye Geneli Saha Mühendisi");
  expect(await titles(page)).not.toContain("Fullstack Developer"); // Berlin
});

test("Türkiye geneli ve Uzaktan yalnızca ayrıca işaretlenince eklenir (formdan)", async ({ page }) => {
  await sql`insert into job (id, source, external_id, url, title, places, country_codes, all_turkey, fields) values ('job-tg', 'kariyer.net', 'tg', 'https://ilan.example/tg', 'Türkiye Geneli Saha Mühendisi', '{}', '{TR}', true, '{backend}')`;
  await asAdmin(page);
  await page.goto("/ilanlar?belirsiz=1&sekme=tumu&f=1&yer=TR-35");
  await expect(cards(page)).toHaveCount(1);
  await page.getByLabel("Türkiye geneli ilanlar da gelsin").check();
  await page.getByRole("button", { name: "Filtrele" }).click();
  expect(await titles(page)).toEqual(["Data Analyst", "Türkiye Geneli Saha Mühendisi"]);
  await page.getByLabel("Uzaktan ilanlar da gelsin").check();
  await page.getByRole("button", { name: "Filtrele" }).click();
  const t = await titles(page);
  expect(t).toContain("Senior Backend Engineer"); // uzaktan
  expect(t).toContain("Türkiye Geneli Saha Mühendisi");
  expect(t).not.toContain("Backend Developer"); // İstanbul
  await page.getByRole("link", { name: "Uzaktan ilanlar filtresini kaldır" }).click();
  await expect(cards(page)).toHaveCount(2);
});

test("yer seçici: Turkey yazınca Türkiye (tümü) önerilir, seçilince kodla süzülür", async ({ page }) => {
  await asAdmin(page);
  await page.goto("/ilanlar?belirsiz=1&sekme=tumu&f=1");
  const box = page.getByRole("combobox", { name: "Ülke / şehir" });
  await box.fill("turkey");
  await expect(page.getByRole("option").first()).toHaveText("Türkiye (tümü)");
  await page.getByRole("option", { name: "Türkiye (tümü)" }).click();
  await page.getByRole("button", { name: "Filtrele" }).click();
  await expect(page).toHaveURL(/yer=TR(&|$)/);
  expect(await titles(page)).not.toContain("Fullstack Developer");
  await expect(cards(page).filter({ hasText: "Mobile Developer (Flutter)" })).toHaveCount(1);
});

test("uzaktan olup Türkiye'den başvurulamayan ilan Türkiye'deki kullanıcıdan gizlenir; Türkiye dışındaki kullanıcıya gizlenmez", async ({ browser }) => {
  await sql`update job set tr_eligible = 'no' where id = 'job-02'`; // Senior Backend Engineer, uzaktan
  await sql`update job set tr_eligible = 'yes' where id = 'job-07'`;
  await member("tr@test.local", ["İzmir, Turkey"]);
  await member("de@test.local", ["Berlin, Germany"]);
  const tr = await (await browser.newContext()).newPage();
  await login(tr, "tr@test.local", PASSWORD);
  await tr.waitForURL("**/ilanlar");
  await tr.goto("/ilanlar?belirsiz=1&sekme=tumu");
  let t = await titles(tr);
  expect(t).not.toContain("Senior Backend Engineer");
  expect(t).toContain("DevOps Engineer"); // uzaktan, uygun
  expect(t).toContain("Data Analyst"); // İzmir
  expect(t).not.toContain("Backend Developer"); // İstanbul
  // seçenek kapatılınca görünür
  await tr.goto("/ilanlar?belirsiz=1&sekme=tumu&f=1&uz=1");
  expect(await titles(tr)).toContain("Senior Backend Engineer");

  const de = await (await browser.newContext()).newPage();
  await login(de, "de@test.local", PASSWORD);
  await de.waitForURL("**/ilanlar");
  await de.goto("/ilanlar?belirsiz=1&sekme=tumu");
  t = await titles(de);
  expect(t).toContain("Senior Backend Engineer");
  expect(t).toContain("Fullstack Developer"); // Berlin
  expect(t).not.toContain("Data Analyst");
});

test("firmalar: ülke/şehir kodu ile o yerde ilanı olan firmalar", async ({ page }) => {
  // Firmalar profil süzgecini uygular (junior + backend olan yönetici yalnız Acme'yi görürdü); burada tüm seviye ve yazılım alanları.
  await sql`update profile set seniority = '{intern,new_grad,junior,mid,senior}'::text[], fields = '{all_engineering}'::text[]`;
  await asAdmin(page);
  await page.goto("/firmalar?yer=TR-35");
  await expect(page.getByTestId("company-card")).toHaveCount(2); // Cetvel (staj, İzmir), Ege Veri Labs
  await page.goto("/firmalar?yer=DE");
  await expect(page.getByTestId("company-card")).toHaveCount(1); // Delta (Berlin)
  await page.goto("/firmalar");
  const box = page.getByRole("combobox", { name: /Ülke \/ şehir/ });
  await box.fill("türkiye");
  await page.getByRole("option", { name: "Türkiye (tümü)" }).click();
  await page.getByRole("button", { name: "Ara", exact: true }).click();
  await expect(page).toHaveURL(/yer=TR/);
  await expect(page.getByTestId("company-card")).toHaveCount(6); // Acme, Birlik, Cetvel, Ege, Fidan, Gri
});
