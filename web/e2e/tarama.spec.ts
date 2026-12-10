import { expect, test } from "./fixtures";
import { ADMIN, insertUser, login, resetDb, sql } from "./helpers";

test.beforeEach(async () => {
  await resetDb();
});

test("cron ucu: belirteç yok/yanlışsa 401", async ({ request }) => {
  expect((await request.get("/api/cron/collect")).status()).toBe(401);
  expect((await request.get("/api/cron/collect", { headers: { authorization: "Bearer yanlis" } })).status()).toBe(401);
  expect((await sql`select 1 from collect_run`).length).toBe(0);
});

test("cron ucu: doğru belirteçle tarar, özet döner ve kaydeder", async ({ request }) => {
  const res = await request.get("/api/cron/collect", { headers: { authorization: "Bearer test-cron-secret-0123456789" } });
  expect(res.status()).toBe(200);
  const body = await res.json();
  expect(body.sources.map((s: { name: string }) => s.name)).toContain("remoteok");
  expect(body.sources.map((s: { name: string }) => s.name)).toContain("workable:fx");
  expect(body.sources.find((s: { name: string }) => s.name === "remoteok").fetched).toBeGreaterThan(0);
  const [r] = await sql`select trigger from collect_run`;
  expect(r.trigger).toBe("cron");
  // Gece akışının son adımı: açık her ilana kural analizi yazılır (AI kapalı).
  const [c] = await sql`select (select count(*)::int from job where closed_at is null) as open, (select count(*)::int from job_analysis where source = 'rules') as rules, (select count(*)::int from job_analysis where source = 'ai') as ai`;
  expect(c.open).toBeGreaterThan(0);
  expect(c.rules).toBe(c.open);
  expect(c.ai).toBe(0);
});

test("üye /admin/tarama sayfasına giremez", async ({ page }) => {
  await insertUser("uye@test.local", "Üye Bir", "member");
  await login(page, "uye@test.local", "uzun-sifre-12345");
  await page.waitForURL("**/ilanlar");
  await page.goto("/admin/tarama");
  await expect(page).toHaveURL(/\/ilanlar$/);
});

test("admin 'Şimdi ilan tara' ile tarar ve özeti görür", async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
  await page.waitForURL("**/ilanlar");
  await page.goto("/admin/tarama");
  await expect(page.getByText("Henüz tarama kaydı yok.")).toBeVisible();
  await page.getByRole("button", { name: "Şimdi ilan tara" }).click();
  await expect(page.getByRole("rowheader", { name: "remoteok" }).first()).toBeVisible({ timeout: 30_000 });
  const [{ n }] = await sql`select count(*)::int as n from job`;
  expect(n).toBeGreaterThan(0);
  await page.reload();
  await expect(page.getByTestId("son-tarama")).toContainText("admin");
});

test("admin 'Açıklamaları tamamla' yalnızca eksik kariyer.net açıklamalarını çeker, seviye ve alanı yeniden hesaplar", async ({ page }) => {
  const ins = (id: string, title: string, desc: string | null) =>
    sql`insert into job (id, source, external_id, url, title, description) values (${id}, 'kariyer.net', ${id}, ${"https://www.kariyer.net/is-ilani/" + id}, ${title}, ${desc})`;
  await ins("k1", "Yazılım Geliştirici", null);
  await ins("k2", "Yazılım Mühendisi Stajyeri", null);
  await ins("k3", "Yazılım Geliştirici", "eski açıklama");
  await login(page, ADMIN.email, ADMIN.password);
  await page.waitForURL("**/ilanlar");
  await page.goto("/admin/tarama");
  await expect(page.getByTestId("eksik-aciklama")).toContainText("2 kariyer.net ilanının açıklaması eksik");
  await page.getByRole("button", { name: "Açıklamaları tamamla" }).click();
  await expect(page.getByTestId("tamamla-sonuc")).toHaveText("2 açıklama alındı, 0 ilanın açıklaması hâlâ eksik.", { timeout: 30_000 });
  const rows = await sql`select id, description, seniority, fields from job order by id`;
  expect(rows[0].description).toContain("React bilgisi");
  expect(rows[0].seniority).toBe("junior");
  expect(rows[1].seniority).toBe("intern");
  expect(rows[2].description).toBe("eski açıklama");
});

test("admin tarama sayfası LinkedIn kotasını gösterir (bu ayın sayaçları)", async ({ page }) => {
  const m = new Date().toISOString().slice(0, 7);
  await sql`insert into collect_state (key, value) values (${`quota:jsearch:${m}`}, '{"n": 12}'), (${`quota:apify:${m}`}, '{"n": 3}')`;
  await login(page, ADMIN.email, ADMIN.password);
  await page.waitForURL("**/ilanlar");
  await page.goto("/admin/tarama");
  await expect(page.getByTestId("linkedin-kota")).toHaveText("LinkedIn kotası: JSearch 12/200, Apify 3/30 bu ay");
});
