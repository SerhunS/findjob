import { expect, test } from "@playwright/test";
import { displayCompanyName } from "../lib/company-name";
import { clusterId } from "../lib/job-cluster";
import { ADMIN, login, resetDb, sql } from "./helpers";

const LEGAL = "TEMSER ÇELİK İML. ISI MAK. SAN. VE TİC. LTD.ŞTİ.";

test.beforeEach(async () => {
  await resetDb();
  await sql`insert into company (id, name, display_name, normalized_name, source) values ('c-temser', ${LEGAL}, ${displayCompanyName(LEGAL)}, 'temser celik iml isi mak', 'seed')`;
  const add = async (id: string, source: string, title: string, location: string, ago: number) => {
    const seen = new Date(Date.now() - ago * 3_600_000).toISOString();
    await sql`insert into job (id, source, external_id, url, title, company_id, company_name, location, country, seniority, fields, cluster_id, first_seen_at, last_seen_at)
              values (${id}, ${source}, ${id}, ${`https://ilan.example/${id}`}, ${title}, 'c-temser', ${LEGAL}, ${location}, 'TR', 'junior', '{backend}'::text[],
                      ${clusterId({ companyName: LEGAL, title, location, country: "TR" })}, ${seen}::timestamptz, ${seen}::timestamptz)`;
  };
  await add("dup-a", "kariyer", "Backend Developer - İstanbul", "İstanbul(Avr.), Ankara, İzmir, Bursa", 5);
  await add("dup-b", "greenhouse:temser", "Junior Backend Developer (m/f/d)", "İstanbul", 1);
  await add("solo", "kariyer", "Makine Mühendisi", "Tüm Türkiye", 2);
});

test("tekrar ilanlar tek kartta birleşir; okunur ad ve kısa konum görünür; ayrıntıda tüm kaynaklar listelenir", async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
  await page.waitForURL("**/ilanlar");
  await page.goto("/ilanlar?sekme=tumu&f=1");
  const cards = page.getByTestId("job-card");
  await expect(cards).toHaveCount(2);
  const dup = cards.filter({ hasText: "Backend Developer" });
  await expect(dup).toHaveCount(1);
  await expect(dup.getByTestId("job-sources")).toHaveText("2 kaynakta");
  await expect(dup).toContainText("Temser Çelik");
  await expect(dup).not.toContainText("LTD");
  await expect(cards.filter({ hasText: "Makine Mühendisi" })).toContainText("Tüm Türkiye");

  await dup.getByRole("link", { name: /Backend Developer/ }).click();
  const list = page.getByTestId("job-sources-list");
  await expect(list).toContainText("2 kaynakta");
  await expect(list.getByRole("link")).toHaveCount(2);
  await expect(list.getByRole("link", { name: /kariyer/ })).toBeVisible();
  await expect(list.getByRole("link", { name: /greenhouse/ })).toBeVisible();
});

test("firma sayfası okunur adı gösterir, resmî adı ayrıca yazar; firma listesi okunur ad kullanır", async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
  await page.waitForURL("**/ilanlar");
  await page.goto("/firmalar/c-temser");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Temser Çelik");
  await expect(page.getByTestId("firma-resmi-ad")).toHaveText(`Resmî ad: ${LEGAL}`);
  await expect(page.getByTestId("job-card")).toHaveCount(2); // tekrar ilan firma sayfasında da tek kart
  await page.goto("/firmalar");
  await expect(page.getByTestId("company-card").first()).toContainText("Temser Çelik");
  await expect(page.getByTestId("company-card").first()).not.toContainText("LTD");
});
