import { expect, test } from "@playwright/test";
import { PASSWORD, insertUser, login, resetDb, sql } from "./helpers";

test.beforeEach(async () => {
  await resetDb();
});

async function seed() {
  const id = await insertUser("lin@test.local", "Lin", "member", PASSWORD, false);
  await sql`insert into profile (user_id, seniority, fields, onboarding_step, kvkk_accepted_at) values (${id}, ${["junior"]}::text[], ${["backend"]}::text[], 3, now())`;
  await sql`insert into company (id, name, display_name, normalized_name, source) values ('c1', 'Acme', 'Acme', 'acme', 'collect')`;
  await sql`insert into job (id, source, external_id, url, title, company_id, company_name, location, country, seniority, fields) values ('j1', 'linkedin:jsearch', 'js-1', 'https://www.linkedin.com/jobs/view/111', 'Junior Backend Developer', 'c1', 'Acme', 'İstanbul, Türkiye', 'TR', 'junior', ${["backend"]}::text[])`;
}

test("LinkedIn kaynaklı ilan 'LinkedIn' etiketi taşır, 'İlana git' LinkedIn adresini açar", async ({ page }) => {
  await seed();
  await login(page, "lin@test.local", PASSWORD);
  await page.waitForURL("**/ilanlar");
  await page.goto("/ilanlar?sekme=tumu&f=1");
  await expect(page.getByTestId("job-source").first()).toHaveText("LinkedIn");
  await page.getByRole("link", { name: "Junior Backend Developer" }).click();
  await expect(page.getByRole("link", { name: /İlana git/ })).toHaveAttribute("href", "https://www.linkedin.com/jobs/view/111");
});

test("ilan ve firma adı düğme yeşili: koyuda #1DB954, açıkta AA metin yeşili #15803D", async ({ page }) => {
  await seed();
  await login(page, "lin@test.local", PASSWORD);
  await page.waitForURL("**/ilanlar");
  await page.goto("/ilanlar?sekme=tumu&f=1");
  const color = (l: ReturnType<typeof page.locator>) => l.evaluate((el) => getComputedStyle(el).color);
  const title = page.getByTestId("job-card").getByRole("link", { name: "Junior Backend Developer" });
  const comp = page.getByTestId("job-card").getByRole("link", { name: "Acme" });
  expect(await color(title)).toBe("rgb(29, 185, 84)");
  expect(await color(comp)).toBe("rgb(29, 185, 84)");
  await title.click();
  await page.waitForURL(/\/ilanlar\/j1$/);
  expect(await color(page.getByRole("heading", { level: 1 }))).toBe("rgb(29, 185, 84)");
  await page.getByRole("button", { name: "Açık temaya geç" }).click();
  // tema geçişi animasyonlu: son renge oturana kadar bekle
  await expect.poll(() => color(page.getByRole("heading", { level: 1 }))).toBe("rgb(21, 128, 61)");
  await page.goto("/firmalar/c1");
  expect(await color(page.getByRole("heading", { level: 1 }))).toBe("rgb(21, 128, 61)");
  await page.goto("/ilanlar?sekme=tumu&f=1");
  expect(await color(page.getByTestId("job-card").getByRole("link", { name: "Junior Backend Developer" }))).toBe("rgb(21, 128, 61)");
});
