import { expect, test } from "./fixtures";
import type { Page } from "@playwright/test";
import { ADMIN, adminId, login, resetDb, sql } from "./helpers";
import { seedDemo } from "./seed";

test.beforeEach(async () => {
  await resetDb();
  await seedDemo(sql);
  // Admin profili: junior + backend. job-01: Docker/Python geçen Türkçe açıklama; kullanıcı becerileri: Docker, Python, Ağ yönetimi.
  await sql`update job set description = 'Docker ve Python bilen backend geliştirici arıyoruz. Deneyim sahibi, tercihen ekip çalışması ile uyumlu adaylar.' where id = 'job-01'`;
  await sql`insert into fact (id, user_id, kind, data) values ('f-skill', ${await adminId()}, 'skill', ${JSON.stringify({ category: "Araçlar", items: ["Docker", "Python", "Ağ yönetimi"] })}::jsonb)`;
});

const cards = (p: Page) => p.getByTestId("job-card");
const scoreNum = (t: string) => Number(t.replace(/\D/g, "")); // "%87" -> 87

async function jobScores(page: Page) {
  return (await cards(page).getByTestId("job-score").allInnerTexts()).map(scoreNum);
}

test("ilanlar varsayılan olarak puana göre, 'En yeni' seçilince tarihe göre sıralanır; puan ve nedenler görünür", async ({ page }) => {
  // Kayıtlı puan kümesi = profil varsayılanları: tüm seviyeler ve yazılım alanları (seviyesi belirsiz ve alanı boş ilanlar kümede değildir).
  await sql`update profile set seniority = '{intern,new_grad,junior,mid,senior}'::text[], fields = '{all_engineering}'::text[]`;
  await login(page, ADMIN.email, ADMIN.password);
  await page.waitForURL("**/ilanlar");
  await page.goto("/ilanlar?sekme=tumu");
  const byScore = await jobScores(page);
  expect(byScore.length).toBeGreaterThan(10);
  await expect(cards(page)).toHaveCount(byScore.length);
  expect(byScore).toEqual([...byScore].sort((a, b) => b - a));

  const first = cards(page).first();
  await expect(first).toContainText("Backend Developer");
  // v3: 100 üzerinden puan yüzde (%NN) gösterilir (beceri ve istekler, rol, deneyim, metin, koşullar, tazelik); kesin değer BM25 kümesine göre oynar.
  await expect(first.getByTestId("job-score")).toHaveText(/^%\d{1,3}$/);
  expect(scoreNum(await first.getByTestId("job-score").innerText())).toBeGreaterThanOrEqual(85);
  await expect(first.getByTestId("job-reasons")).toHaveText("Backend ✓ · Junior ✓ · 2 beceri eşleşti: Docker, Python · Dil ✓");
  // Eski ama uygun ilan (job-17) puan sıralamasında yeni ama zayıf ilanların önünde.
  const titles = await cards(page).locator("h3").allInnerTexts();
  expect(titles.indexOf("Backend Developer (eski ilan)")).toBeLessThan(titles.length - 3); // en zayıf ilanların önünde
  expect(await page.getByTestId("job-score").first().evaluate((e) => e.className)).toContain("border-ok"); // >= %80 yeşil
  await page.screenshot({ path: "../docs/screens/g8/ilanlar.png", fullPage: true });

  await page.getByTestId("siralama").getByRole("link", { name: "En yeni" }).click();
  await expect(page).toHaveURL(/sirala=yeni/);
  const byDate = await jobScores(page);
  expect(byDate).not.toEqual([...byDate].sort((a, b) => b - a)); // tarih sırası puan sırası değil
  const dateTitles = await cards(page).locator("h3").allInnerTexts();
  expect(dateTitles.indexOf("Backend Developer (eski ilan)")).toBeGreaterThan(dateTitles.indexOf("Game Developer"));
  await expect(page.getByTestId("siralama").getByRole("link", { name: "En yeni" })).toHaveAttribute("aria-current", "true");

  await page.getByTestId("siralama").getByRole("link", { name: "Uygunluk" }).click();
  await expect(page).not.toHaveURL(/sirala=/);
  expect(await jobScores(page)).toEqual(byScore);
});

test("sıralama denetimi yalnız Yeni/Tümü sekmelerinde görünür", async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
  await page.waitForURL("**/ilanlar");
  await expect(page.getByTestId("siralama")).toBeVisible();
  await page.goto("/ilanlar?sekme=basvurulan");
  await expect(page.getByTestId("siralama")).toHaveCount(0);
});

test("firmalar puana göre sıralanır, puan ve en uygun ilan görünür; ilansız firmada puan yok", async ({ page }) => {
  // Firmalar profil süzgecini uygular (junior + backend olan yönetici yalnız Acme'yi görürdü); burada tüm seviye ve yazılım alanları.
  await sql`update profile set seniority = '{intern,new_grad,junior,mid,senior}'::text[], fields = '{all_engineering}'::text[]`;
  await login(page, ADMIN.email, ADMIN.password);
  await page.waitForURL("**/ilanlar");
  await page.goto("/firmalar");
  const cos = page.getByTestId("company-card");
  const scores = (await cos.getByTestId("firma-puan").allInnerTexts()).map(scoreNum);
  expect(scores.length).toBeGreaterThan(3);
  expect(scores).toEqual([...scores].sort((a, b) => b - a));
  await expect(cos.first()).toContainText("Acme Yazılım");
  expect(scoreNum(await cos.first().getByTestId("firma-puan").innerText())).toBeGreaterThanOrEqual(85);
  await expect(cos.first().getByTestId("firma-puan")).toHaveText(/^%\d{2,3}$/);
  // Puan dökümü: en uygun ilanın istek satırları (✓/✗/?) ve sektör (analiz varsa).
  const dokum = cos.first().getByTestId("firma-dokum");
  await dokum.getByText("Puan dökümü").click();
  await expect(dokum.getByTestId("req-line").first()).toBeVisible();
  expect(await dokum.getByTestId("req-line").count()).toBeLessThanOrEqual(5);
  await expect(dokum).toContainText("En uygun ilan: Backend Developer");
  await expect(cos.first().getByText("En uygun:")).toBeVisible();
  await expect(cos.first().getByRole("list", { name: /açık ilanları/ }).locator("li").first().getByRole("link")).toHaveText("Backend Developer");
  await page.screenshot({ path: "../docs/screens/g8/firmalar.png", fullPage: true });

  await page.goto("/firmalar?sekme=tumu");
  await expect(cos.filter({ hasText: "Boş Havuz" }).getByTestId("firma-puan")).toHaveCount(0);
  await expect(cos.last()).toContainText("Boş Havuz");

  await page.goto("/firmalar/c-acme");
  await expect(page.getByTestId("firma-puan-satiri")).toContainText(/Uygunluk %(8[5-9]|9\d|100)/);
});

test("Hedef firma etiketi: firmada 'Hedef firma' / 'Hedeflerimde', ilanda 'İlgileniyorum'; İlgilendiklerim'de 'Hedef firmalar'", async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
  await page.waitForURL("**/ilanlar");
  await page.goto("/firmalar/c-acme");
  await page.getByRole("button", { name: "Hedef firma" }).first().click();
  await expect(page.getByRole("button", { name: "Hedeflerimde" }).first()).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("job-card").first().getByRole("button", { name: "İlgileniyorum" })).toBeVisible();
  await page.goto("/ilgilendiklerim?sekme=firmalar");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hedef firmalar");
});

test("Firma ekle: firma oluşur, Hedef firma olur, doğrulanır ve sayfasına gidilir; aynı firma tekrar eklenmez; geçersiz adres reddedilir", async ({ page }) => {
  await login(page, ADMIN.email, ADMIN.password);
  await page.waitForURL("**/ilanlar");
  await page.goto("/firmalar");
  await page.getByText("Firma ekle", { exact: true }).click();
  await page.getByRole("textbox", { name: "Firma adı" }).fill("Acme Corp");
  await page.getByRole("textbox", { name: "Web sitesi" }).fill("ftp://acme.example.com");
  await page.getByRole("button", { name: "Ekle", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Web sitesi" })).toContainText("http:// veya https://");
  expect(await sql`select 1 from company where source = 'manual'`).toHaveLength(0);

  await page.getByRole("textbox", { name: "Web sitesi" }).fill("https://acme.com");
  await page.getByRole("button", { name: "Ekle", exact: true }).click();
  await page.waitForURL(/\/firmalar\/(?!\?)[^/?]+$/, { timeout: 30_000 });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Acme");
  await expect(page.getByRole("button", { name: "Hedeflerimde" }).first()).toHaveAttribute("aria-pressed", "true");
  const [c] = await sql`select id, source, domain, website, verified_at from company where name = 'Acme Corp'`;
  expect(c.source).toBe("manual");
  expect(c.domain).toBe("acme.com");
  expect(c.verified_at).not.toBeNull();
  const [{ n }] = await sql`select count(*)::int as n from company_evidence where company_id = ${c.id}`;
  expect(n).toBeGreaterThan(0);
  const [{ s }] = await sql`select count(*)::int as s from interest where target_id = ${c.id} and target_type = 'company'`;
  expect(s).toBe(1);

  await page.goto("/firmalar?sekme=tumu");
  await page.getByText("Firma ekle", { exact: true }).click();
  await page.getByRole("textbox", { name: "Firma adı" }).fill("ACME corp");
  await page.getByRole("textbox", { name: "Web sitesi" }).fill("https://www.acme.com");
  await page.getByRole("button", { name: "Ekle", exact: true }).click();
  await page.waitForURL(`**/firmalar/${c.id}`);
  const [{ k }] = await sql`select count(*)::int as k from company where source = 'manual'`;
  expect(k).toBe(1);
});
