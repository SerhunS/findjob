import { expect, test } from "./fixtures";
import type { Page } from "@playwright/test";
import { ADMIN, login, resetDb, sql } from "./helpers";
import { seedDemo } from "./seed";
import { db } from "../db";
import { fetchKariyerDetail, parseKariyerDetail } from "../collect/kariyer";
import { checkLiveness } from "../lib/liveness";
import { fillDescriptions } from "../lib/job-detail";
import { readFileSync } from "node:fs";

test.beforeEach(async () => {
  await resetDb();
});

const cards = (page: Page) => page.getByTestId("job-card");

test("belirsiz seviye: yeni/tümü listesinde varsayılan gizli, 'belirsiz' kutusu ve chip ile açılıp kapanır; başvurulan sekmesi süzülmez", async ({ page }) => {
  await seedDemo(sql);
  await login(page, ADMIN.email, ADMIN.password);
  await page.waitForURL("**/ilanlar");
  await page.goto("/ilanlar?sekme=tumu&f=1");
  await expect(cards(page)).toHaveCount(16); // 20 - 1 kapalı - 1 belirsiz - 2 meslek dışı (alanı boş mühendislik ilanları)
  await expect(page.getByRole("heading", { name: "Fullstack Developer" })).toHaveCount(0);

  await page.getByLabel("Seviyesi belirsiz ilanları da göster").check();
  await page.getByRole("button", { name: "Filtrele" }).click();
  await expect(page).toHaveURL(/belirsiz=1/);
  await expect(cards(page)).toHaveCount(17);
  await expect(page.getByRole("heading", { name: "Fullstack Developer" })).toBeVisible();

  await page.getByRole("link", { name: "Belirsiz filtresini kaldır" }).click();
  await expect(cards(page)).toHaveCount(16);

  // başvurulan sekmesi kullanıcının kendi kaydıdır: belirsiz seviyeli ilan da görünür
  const [{ id }] = await sql`select id from "user" where email = ${ADMIN.email}`;
  await sql`insert into application (id, user_id, job_id, status) values ('app-1', ${id}, 'job-06', 'applied')`;
  await page.goto("/ilanlar?sekme=basvurulan&f=1");
  await expect(page.getByRole("heading", { name: "Fullstack Developer" })).toBeVisible();
});

// Gerçek ağ yok: detaylar collect/fixtures'tan okunur (fetchKariyerDetail yerine enjekte).
const fx = async (id: string) => parseKariyerDetail(JSON.parse(readFileSync(`collect/fixtures/kariyer-detail-${id}.json`, "utf8")));

test("backfill: detay alanları seviyeyi çözer (yıl etiketi yener), kaldırılan ilan kapanır, devam ettirilebilir", async () => {
  const ins = (id: string, title: string) =>
    sql`insert into job (id, source, external_id, url, title, description) values (${id}, 'kariyer.net', ${id}, ${"https://www.kariyer.net/is-ilani/" + id}, ${title}, null)`;
  await ins("900101", "Yazılım Geliştirici"); // Uzman Yardımcısı + 1-3 yıl -> yıl: junior (2)
  await ins("900102", "Backend Developer"); // Yönetici + En az 6 yıl -> senior
  await ins("900103", "Yazılım Geliştirici"); // yayından kaldırıldı
  await ins("900104", "Yazılım Uzmanı"); // Orta Düzey, yıl yok -> field mid
  const calls: string[] = [];
  const fetchDetail = (async (id: string) => (calls.push(id), fx(id))) as typeof fetchKariyerDetail;
  const r = await fillDescriptions(db, Date.now() + 60_000, fetchDetail, async () => {}, { all: true });
  expect(r).toEqual({ filled: 4, remaining: 0 });
  const rows = await sql`select id, seniority, seniority_source, seniority_confidence, level_raw, experience_min, experience_max, closed_at, detail_fetched_at from job order by id`;
  expect(rows.map((x) => [x.seniority, x.seniority_source, x.level_raw, x.experience_min, x.experience_max])).toEqual([
    ["junior", "years", "Uzman Yardımcısı", 1, 3],
    ["senior", "years", "Yönetici", 6, null],
    ["unknown", null, null, null, null],
    ["mid", "field", "Orta Düzey", null, null],
  ]);
  expect(rows[2].closed_at).not.toBeNull();
  expect(rows.every((x) => x.detail_fetched_at)).toBe(true);
  // ikinci koşu: işaretli ilanlar yeniden çekilmez
  calls.length = 0;
  expect((await fillDescriptions(db, Date.now() + 60_000, fetchDetail, async () => {}, { all: true })).filled).toBe(0);
  expect(calls).toEqual([]);
});

test("backfill sırası: seviyesi belirsiz önce gelir", async () => {
  const ins = (id: string, title: string, ago: number) =>
    sql`insert into job (id, source, external_id, url, title, description, first_seen_at) values (${id}, 'kariyer.net', ${id}, ${"https://x/" + id}, ${title}, null, now() - ${ago} * interval '1 day')`;
  await ins("900104", "Junior Developer", 0); // başlıktan junior, yeni
  await ins("900101", "Yazılım Geliştirici", 5); // belirsiz, eski
  await sql`update job set seniority = 'junior' where id = '900104'`;
  const calls: string[] = [];
  await fillDescriptions(db, Date.now() + 60_000, (async (id: string) => (calls.push(id), fx(id))) as typeof fetchKariyerDetail, async () => {});
  expect(calls).toEqual(["900101", "900104"]);
});

test("canlılık denetimi: ATS 404 ve kariyer.net kaldırıldı kapanır; JSearch last_seen yaşına göre; manuel ve açık olanlar kalır; bütçe uygulanır", async () => {
  const ins = (id: string, source: string, ext: string, seenDaysAgo = 0) =>
    sql`insert into job (id, source, external_id, url, title, last_seen_at) values (${id}, ${source}, ${ext}, ${"https://x/" + id}, 'Dev', now() - ${seenDaysAgo} * interval '1 day')`;
  await ins("gh-gone", "greenhouse:acme", "1");
  await ins("gh-open", "greenhouse:acme", "2");
  await ins("lv-gone", "lever:acme", "3");
  await ins("ab-open", "ashby:acme", "a1");
  await ins("ab-gone", "ashby:acme", "a2");
  await ins("kr-gone", "kariyer.net", "900103");
  await ins("kr-open", "kariyer.net", "900101");
  await ins("js-old", "jsearch", "j1", 30);
  await ins("js-new", "jsearch", "j2", 1);
  await ins("man", "manual", "m1", 90);
  const urls: string[] = [];
  const fetchUrl = async (u: string) => {
    urls.push(u);
    if (u.includes("ashbyhq")) return { status: 200, text: JSON.stringify({ jobs: [{ id: "a1" }] }) };
    return { status: u.endsWith("/1") || u.endsWith("/3") ? 404 : 200, text: "{}" };
  };
  const fetchDetail = (async (id: string) => fx(id)) as typeof fetchKariyerDetail;
  const r = await checkLiveness(db, Date.now() + 60_000, { fetchUrl, fetchDetail, delay: async () => {}, cap: 50 });
  const closed = (await sql`select id from job where closed_at is not null order by id`).map((x) => x.id);
  expect(closed).toEqual(["ab-gone", "gh-gone", "js-old", "kr-gone", "lv-gone"]);
  expect(r.checked).toBe(9); // manuel hariç
  expect(urls.filter((u) => u.includes("ashbyhq"))).toHaveLength(1); // Ashby panosu tek istek
  // bütçe: cap=2 -> en eski denetlenmemiş 2 ilan
  await sql`update job set closed_at = null, live_checked_at = null`;
  expect((await checkLiveness(db, Date.now() + 60_000, { fetchUrl, fetchDetail, delay: async () => {}, cap: 2 })).checked).toBe(2);
  expect((await sql`select 1 from job where live_checked_at is not null`).length).toBe(2);
  // ağ hatası kapatmaz
  await sql`update job set closed_at = null, live_checked_at = null`;
  const boom = async () => { throw new Error("ağ"); };
  await checkLiveness(db, Date.now() + 60_000, { fetchUrl: boom, fetchDetail: boom as unknown as typeof fetchKariyerDetail, delay: async () => {}, cap: 50 });
  expect((await sql`select id from job where closed_at is not null`).map((x) => x.id).sort()).toEqual(["js-old"]);
});
