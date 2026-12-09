import { expect, settled, test } from "./fixtures";
import type { Page } from "@playwright/test";
import { PASSWORD, insertUser, login, resetDb, sql } from "./helpers";

const EMAIL = "meslek@test.local";

test.beforeEach(async () => {
  await resetDb();
  const id = await insertUser(EMAIL, "Meslek Kişi", "member", PASSWORD, false);
  await sql`insert into profile (user_id, seniority, fields, onboarding_step, kvkk_accepted_at) values (${id}, '{junior}'::text[], '{all_engineering}'::text[], 3, now())`;
  for (const [cid, name] of [["m-gomulu", "Gömülü Atölye"], ["m-ee", "Voltaj Elektrik"], ["m-gida", "Lezzet Gıda"], ["m-yazilim", "Kod Yazılım"]])
    await sql`insert into company (id, name, normalized_name, domain, country, city, source) values (${cid}, ${name}, ${cid}, ${`${cid}.example`}, 'Türkiye', 'İzmir', 'seed')`;
  // [id, başlık, firma, alanlar]: Elektrik Elektronik ilanına eski kural gömülü alan vermiş (stale) ve analizi yazılım değil diyor.
  const jobs: [string, string, string, string[]][] = [
    ["m-j1", "Gömülü Yazılım Mühendisi", "m-gomulu", ["embedded"]],
    ["m-j2", "Elektrik Elektronik Mühendisi", "m-ee", ["embedded"]],
    ["m-j3", "Gıda Mühendisi", "m-gida", []],
    ["m-j4", "Backend Developer", "m-yazilim", ["backend"]],
  ];
  for (const [jid, title, cid, fields] of jobs)
    await sql`insert into job (id, source, external_id, url, title, company_id, company_name, location, country, seniority, fields, description, first_seen_at, last_seen_at, places, country_codes, work_mode, all_turkey)
      values (${jid}, 'kariyer', ${jid}, ${`https://ilan.example/${jid}`}, ${title}, ${cid}, 'x', 'İzmir', 'Türkiye', 'junior', ${fields}::text[], ${`${title} için örnek açıklama.`}, now(), now(), '{TR-35}'::text[], '{TR}'::text[], 'onsite', false)`;
  await sql`insert into job_analysis (job_id, version, source, content_hash, data) values ('m-j2', 1, 'ai', 'x', ${JSON.stringify({ occupation: "Elektrik Elektronik Mühendisi", isSoftware: false, fields: [] })}::jsonb)`;
});

const cards = (page: Page) => page.getByTestId("job-card");

test("yazılım profili: Elektrik Elektronik ve Gıda Mühendisi ilanları ve firmaları hiçbir listede görünmez; Gömülü Yazılım Mühendisi görünür", async ({ page }) => {
  await login(page, EMAIL, PASSWORD);
  await page.waitForURL("**/ilanlar");
  for (const sekme of ["yeni", "tumu"]) {
    await page.goto(`/ilanlar?sekme=${sekme}`);
    await settled(page);
    const t = (await cards(page).locator("h3").allInnerTexts()).sort();
    expect(t, sekme).toEqual(["Backend Developer", "Gömülü Yazılım Mühendisi"]);
  }
  await page.goto("/firmalar");
  await settled(page);
  const body = page.locator("#ana-icerik");
  await expect(body).toContainText("Gömülü Atölye");
  await expect(body).toContainText("Kod Yazılım");
  await expect(body).not.toContainText("Voltaj Elektrik");
  await expect(body).not.toContainText("Lezzet Gıda");
  await expect(body).not.toContainText("Elektrik Elektronik Mühendisi");
  await expect(body).not.toContainText("Gıda Mühendisi");

  await page.goto("/firmalar?sekme=tumu"); // ilanı olmayanlar da listelenir ama ilan başlığı ve açık ilan sayısı meslek içinden gelir
  await expect(body).not.toContainText("Elektrik Elektronik Mühendisi");
  await expect(body).not.toContainText("Gıda Mühendisi");

  await page.goto("/firmalar/m-ee");
  await expect(page.getByText("Açık ilanlar (0)")).toBeVisible();
  await expect(page.locator("#ana-icerik")).not.toContainText("Elektrik Elektronik Mühendisi");
  await page.goto("/firmalar/m-gomulu");
  await expect(page.getByText("Açık ilanlar (1)")).toBeVisible();
});

test("Arama profili: meslek seçimi ve 'Tüm alanlar (meslek)' seçeneği; kayıt meslekle birlikte saklanır", async ({ page }) => {
  await login(page, EMAIL, PASSWORD);
  await page.waitForURL("**/ilanlar");
  await page.goto("/profil/arama");
  const meslek = page.getByLabel("Meslek", { exact: true });
  await expect(meslek).toHaveValue("computer_software");
  await expect(meslek.locator("option")).toHaveText(["Bilgisayar ve Yazılım Mühendisliği"]);
  const all = page.getByRole("button", { name: "Tüm alanlar (Bilgisayar ve Yazılım Mühendisliği)", exact: true });
  await expect(all).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Kaydet", exact: true }).first().click();
  await expect(page.getByText("Kaydedildi.")).toBeVisible();
  const [p] = await sql`select profession, fields from profile where user_id = (select id from "user" where email = ${EMAIL})`;
  expect(p.profession).toBe("computer_software");
  expect(p.fields).toEqual(["all_engineering"]);
});
