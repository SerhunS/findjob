import { expect, test } from "./fixtures";
import { ADMIN, insertUser, login, resetDb, sql } from "./helpers";
import { seedDemo } from "./seed";

test.beforeEach(async () => {
  await resetDb();
});

async function seedRun() {
  const summary = {
    startedAt: new Date().toISOString(), durationMs: 250_000, partial: false, companies: 3,
    sources: [{ name: "remoteok", fetched: 5, kept: 5, inserted: 1, updated: 4, closed: 0, errors: 0 }, { name: "jsearch", fetched: 0, kept: 0, inserted: 0, updated: 0, closed: 0, errors: 1, error: "429 kota doldu" }],
  };
  const start = new Date(Date.now() - 3_600_000);
  await sql`insert into collect_run (id, started_at, finished_at, trigger, summary) values ('r1', ${start.toISOString()}::timestamptz, ${new Date(start.getTime() + 250_000).toISOString()}::timestamptz, 'cron', ${JSON.stringify(summary)}::jsonb)`;
}

test("admin /admin'de Sağlık sekmesine düşer; bölümler, durum rozetleri ve yapılacaklar görünür", async ({ page }) => {
  await seedDemo(sql);
  await seedRun();
  await login(page, ADMIN.email, ADMIN.password);
  await page.waitForURL("**/ilanlar");
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/saglik$/);
  const tabs = page.getByRole("navigation", { name: "Admin bölümleri" }).getByRole("link");
  await expect(tabs).toHaveText(["Sağlık", "Davetler", "Kullanıcılar", "Tarama"]);
  for (const id of ["genel", "yapilacaklar", "ilan", "dogruluk", "kullanici", "altyapi"]) await expect(page.getByTestId(`bolum-${id}`)).toBeVisible();
  for (const id of ["genel", "ilan", "dogruluk", "kullanici", "altyapi"]) await expect(page.getByTestId(`bolum-${id}`).locator("[data-status]").first()).toBeVisible();
  await expect(page.getByTestId("genel-skor")).toContainText(/\d+\s*\/ 100/);
  await expect(page.getByTestId("bolum-ilan")).toContainText(/İlan analizi\s*%0 YZ · %0 kural · \d+ eksik/);
  await expect(page.getByTestId("eval-tarih")).toContainText("20 gerçek ilan");
  const todos = page.getByTestId("yapilacaklar");
  await expect(todos).toContainText("jsearch son taramada hata verdi: 429 kota doldu");
  await expect(todos).toContainText("Cron 250 sn");
  await expect(page.getByRole("table", { name: "Kaynak başına son başarılı tarama ve son hata" })).toContainText("429 kota doldu");
});

test("doğruluk örneklemi: etiketlemek doğruluğu günceller", async ({ page }) => {
  await seedDemo(sql);
  await login(page, ADMIN.email, ADMIN.password);
  await page.waitForURL("**/ilanlar");
  await page.goto("/admin/saglik");
  const row = page.locator('[data-kind="seniority:yok"]');
  await expect(row).toContainText("0/50");
  await row.getByRole("link", { name: /Etiketle/ }).click();
  await page.waitForURL("**/ornekleme?kind=seniority%3Ayok");
  const rows = page.getByTestId("ornek-satir");
  await expect(rows).toHaveCount(10);
  // 1) olduğu gibi (doğru) kaydet
  await rows.first().getByRole("button", { name: /Kaydet/ }).click();
  await expect(page.getByText("1/50 etiketlendi")).toBeVisible();
  // 2) farklı seviye seçerek (yanlış) kaydet
  const sel = rows.first().getByRole("combobox");
  const cur = await sel.inputValue();
  await sel.selectOption(cur === "senior" ? "junior" : "senior");
  await rows.first().getByRole("button", { name: /Kaydet/ }).click();
  await expect(page.getByText("2/50 etiketlendi")).toBeVisible();
  await page.goto("/admin/saglik");
  await expect(row).toContainText("2/50");
  await expect(row).toContainText("%50");
  const [{ n }] = await sql`select count(*)::int n from seniority_label where kind = 'seniority:yok'`;
  expect(n).toBe(2);
});

test("üye Sağlık ve örnekleme sayfalarına giremez", async ({ page }) => {
  await insertUser("uye@test.local", "Üye Bir", "member");
  await login(page, "uye@test.local", "uzun-sifre-12345");
  await page.waitForURL("**/ilanlar");
  for (const p of ["/admin/saglik", "/admin/saglik/ornekleme"]) {
    await page.goto(p);
    await expect(page).toHaveURL(/\/ilanlar$/);
  }
});

test("Tarama: sütun açıklamaları ve eksik açıklama yokken doğru metin", async ({ page }) => {
  await seedRun();
  await login(page, ADMIN.email, ADMIN.password);
  await page.waitForURL("**/ilanlar");
  await page.goto("/admin/tarama");
  await expect(page.getByRole("columnheader", { name: /Çekilen/ })).toContainText("Kaynaktan bu taramada indirilen");
  await expect(page.getByTestId("eksik-aciklama")).toContainText("Eksik açıklama yok");
  await expect(page.getByTestId("eksik-aciklama")).not.toContainText("0 kariyer.net");
});
