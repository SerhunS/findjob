import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { ADMIN, adminId, login, resetDb, sql } from "./helpers";
import { seedDemo } from "./seed";

const DESC = `Fintech ekibimize backend geliştirici arıyoruz.

Aranan Nitelikler:
- En az 3 yıl deneyim
- Python ve Docker bilgisi
- Kafka ve Kubernetes deneyimi
- Lisans mezunu

Tercih Sebebi:
- Redis bilgisi`;

test.beforeEach(async () => {
  await resetDb();
  await seedDemo(sql);
  await sql`update job set description = ${DESC} where id = 'job-01'`;
  await sql`insert into fact (id, user_id, kind, data) values ('f-skill', ${await adminId()}, 'skill', ${JSON.stringify({ category: "Araçlar", items: ["Docker", "Python"] })}::jsonb)`;
  await sql`insert into fact (id, user_id, kind, data) values ('f-exp', ${await adminId()}, 'experience', ${JSON.stringify({ company: "X", title: "Junior Backend Developer", start: "2025-01", end: "", bullets: ["Python ile API"] })}::jsonb)`;
  await sql`insert into fact (id, user_id, kind, data) values ('f-edu', ${await adminId()}, 'education', ${JSON.stringify({ school: "MCBU", degree: "Bilgisayar Mühendisliği" })}::jsonb)`;
});

test("migration varsayılan genel ağırlık satırını ekler", async () => {
  const [r] = await sql`select weights from score_weights where scope = 'global'`;
  expect(r.weights).toMatchObject({ skills: 35, role: 15, experience: 15, text: 15, conditions: 10, freshness: 10, requiredBoost: 2, halfLifeDays: 14 });
});

test("ilan sayfası: sağda Eşleşme raporu; yüzde, hedef, var/eksik beceriler, deneyim, koşullar", async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
  await page.waitForURL("**/ilanlar");
  await page.goto("/ilanlar/job-01");
  const panel = page.getByTestId("match-report");
  await expect(panel.getByRole("heading", { name: "Eşleşme raporu", level: 2 })).toBeVisible();
  const pct = Number((await panel.getByTestId("match-percent").innerText()).replace(/\D/g, ""));
  expect(pct).toBeGreaterThan(20);
  expect(pct).toBeLessThan(100);
  await expect(panel.getByRole("img", { name: new RegExp(`Eşleşme yüzde ${pct}, hedef yüzde 75`) })).toBeVisible();
  await expect(panel).toContainText(/Hedef(in|e) \(%75\)/);

  // Var/eksik: Docker + Python var; Kafka + Kubernetes eksik; Redis (tercih) eksik.
  const have = panel.getByTestId("beceri-var");
  await expect(have.first()).toContainText("Docker");
  await expect(have.first()).toContainText("Python");
  const lack = panel.getByTestId("beceri-eksik");
  await expect(lack.first()).toContainText("Kafka");
  await expect(lack.first()).toContainText("Kubernetes");
  await expect(lack.nth(1)).toContainText("Redis");
  await expect(lack.first().getByText("eksik", { exact: false }).first()).toBeAttached(); // ekran okuyucu metni

  await expect(panel.getByTestId("match-experience")).toContainText("ilan en az 3 yıl istiyor");
  const conds = panel.getByTestId("match-conditions");
  await expect(conds).toContainText("Eğitim: Lisans");
  await expect(conds.getByText("uygun", { exact: false }).first()).toBeAttached();

  // Sağ sütunda: panelin sol kenarı ilan açıklamasının sağında.
  const a = await page.locator("#aciklama").boundingBox();
  const b = await panel.boundingBox();
  expect(b!.x).toBeGreaterThan(a!.x + 200);
  await page.screenshot({ path: "../docs/screens/v4/eslesme-raporu.png", fullPage: true });
});

test("rapor ağırlıkları score_weights tablosundan okur (yalnız rol -> %100 ve puan dökümü)", async ({ page }) => {
  await sql`update score_weights set weights = '{"skills":0,"role":10,"experience":0,"text":0,"conditions":0,"freshness":0}'::jsonb where scope = 'global'`;
  await login(page, ADMIN.email, ADMIN.password);
  await page.waitForURL("**/ilanlar");
  await page.goto("/ilanlar/job-01");
  await expect(page.getByTestId("match-percent")).toHaveText("%100");
  await page.getByText("Puan dökümü").click();
  await expect(page.getByTestId("match-report")).toContainText("Rol");
});

test("kesin elenen ilan: seviye uzaklığı > 2 ise rapor 'puanlanmadı' der", async ({ page }) => {
  await sql`update profile set seniority = '{intern}'`;
  await login(page, ADMIN.email, ADMIN.password);
  await page.waitForURL("**/ilanlar");
  await page.goto("/ilanlar/job-02"); // Senior Backend Engineer
  await expect(page.getByTestId("match-excluded")).toContainText("puanlanmadı");
  await expect(page.getByTestId("match-percent")).toHaveCount(0);
});

test("gerçek ilan (kariyer.net Yazılım Stajyeri): uyum/kod inceleme cümlesi beceri üretmez, görevlerdeki teknolojiler tercih; başlıkta kısa konum", async ({ page }) => {
  const ads = JSON.parse(readFileSync("lib/fixtures/real-jobs-g1.json", "utf8")) as { id: string; description: string }[];
  const tunca = ads.find((a) => a.id === "tunca-yazilim-stajyeri")!;
  await sql`update job set description = ${tunca.description}, location = 'İstanbul(Asya) +80 il daha' where id = 'job-01'`;
  await login(page, ADMIN.email, ADMIN.password);
  await page.waitForURL("**/ilanlar");
  await page.goto("/ilanlar/job-01");
  const panel = page.getByTestId("match-report");
  await expect(panel).toContainText("JavaScript");
  await expect(panel).not.toContainText("Cybersecurity");
  await expect(panel).not.toContainText("Code Review");
  await expect(panel).not.toContainText("Data Visualization");
  await expect(page.getByRole("banner").or(page.locator("main")).first()).toContainText("Tüm Türkiye");
  await expect(page.locator("body")).not.toContainText("+80 il daha");
});
