import { expect, test } from "./fixtures";
import type { Page } from "@playwright/test";
import { buildPdf, CV_LINES } from "./cv-fixtures";
import { PASSWORD, insertUser, login, resetDb, sql } from "./helpers";
import { seedDemo } from "./seed";

let uid: string;
test.beforeEach(async () => {
  await resetDb();
  await seedDemo(sql);
  uid = await insertUser("ada@test.local", "Ada Yılmaz", "member");
  const facts = [
    ["summary", { text: "Backend odaklı mühendis." }],
    ["experience", { company: "Örnek Yazılım", title: "Geliştirici", start: "2022-06", end: "", bullets: ["API yazdım"] }],
    ["skill", { category: "Diller", items: ["TypeScript", "PostgreSQL"] }],
    ["link", { label: "GitHub", url: "https://github.com/ada-ornek" }],
  ] as const;
  for (const [i, [kind, data]] of facts.entries()) await sql`insert into fact (id, user_id, kind, data) values (${`f${i}`}, ${uid}, ${kind}, ${JSON.stringify(data)}::jsonb)`;
});

async function as(page: Page, email = "ada@test.local") {
  await login(page, email, PASSWORD);
  await page.waitForURL("**/ilanlar");
}
const generate = async (page: Page, jobId = "job-01") => {
  await page.goto(`/ilanlar/${jobId}`);
  await page.getByRole("button", { name: "Başvuru belgeleri oluştur" }).click();
  await expect(page).toHaveURL(/#belgeler$/);
  await expect(page.getByRole("link", { name: "CV (PDF)" })).toBeVisible();
};

test("ilan ve firma yıldızı İlgilendiklerim'de görünür; kartta yeni rozet, yaş, Doğrula bağlantısı", async ({ page }) => {
  await as(page);
  await page.goto("/ilanlar?sekme=tumu&f=1");
  const card = page.getByTestId("job-card").filter({ has: page.locator("h3", { hasText: /^Backend Developer$/ }) });
  await expect(card.getByText("Yeni", { exact: true })).toBeVisible();
  await expect(card.getByText("bugün")).toBeVisible();
  await expect(card.getByRole("link", { name: "Doğrula" })).toHaveAttribute("href", /\/ilanlar\/job-01#dogrula$/);
  await expect(card.getByRole("button", { name: "Başvurdum" })).toHaveCount(0);
  await card.getByRole("button", { name: "İlgileniyorum" }).click();
  await expect(card.getByRole("button", { name: "İlgileniyorum" })).toHaveAttribute("aria-pressed", "true");

  await page.goto("/firmalar/c-acme");
  await page.getByRole("button", { name: "Hedef firma" }).first().click();
  await expect(page.getByRole("button", { name: "Hedeflerimde" }).first()).toHaveAttribute("aria-pressed", "true");

  await page.goto("/ilgilendiklerim");
  await expect(page.getByTestId("interest-job")).toHaveCount(1);
  await expect(page.getByTestId("interest-job")).toContainText("Backend Developer");
  await page.screenshot({ path: process.env.G1_SHOT_IL ?? "/tmp/g1-ilgilendiklerim.png", fullPage: true });
  await page.getByRole("link", { name: "Firmalar", exact: true }).last().click();
  await expect(page.getByTestId("interest-company")).toHaveCount(1);
  await expect(page.getByTestId("interest-company")).toContainText("Acme Yazılım");

  await page.goto("/ilgilendiklerim");
  await page.getByTestId("interest-job").getByRole("button", { name: "İlgileniyorum" }).click();
  await expect(page.getByTestId("interest-job")).toHaveCount(0);
});

test("belgeler üretilir: PDF ve Word indirilir, mail metni görünür, belgeler Profil > Belgeler'de listelenir", async ({ page }) => {
  await as(page);
  await generate(page);
  const pdf = await page.request.get((await page.getByRole("link", { name: "CV (PDF)" }).getAttribute("href"))!);
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect(pdf.headers()["content-disposition"]).toContain("attachment");
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
  const docx = await page.request.get((await page.getByRole("link", { name: "CV (Word)" }).getAttribute("href"))!);
  expect(docx.status()).toBe(200);
  expect(docx.headers()["content-type"]).toContain("wordprocessingml");
  expect((await docx.body()).subarray(0, 2).toString()).toBe("PK");

  await page.getByText("Başvuru maili metni").click();
  const mail = page.getByTestId("mail-text");
  await expect(mail).toContainText("CV'm ektedir.");
  await expect(mail).toContainText("Ada Yılmaz");
  await expect(mail).toContainText("Backend Developer");
  expect((await mail.innerText()).split(/\s+/).length).toBeLessThanOrEqual(120);
  await page.screenshot({ path: process.env.G1_SHOT_JOB ?? "/tmp/g1-ilan.png", fullPage: true });

  // yeniden üretim öncekilerin yerini alır
  await page.getByRole("button", { name: "Belgeleri yeniden oluştur" }).click();
  await expect(page.getByRole("link", { name: "CV (PDF)" })).toBeVisible();
  expect(await sql`select id from document where user_id = ${uid}`).toHaveLength(3);
  const [a] = await sql`select status, cv_id from application where user_id = ${uid}`;
  expect(a.status).toBe("prepared");
  expect(a.cv_id).toBeTruthy();

  await page.goto("/profil/belgeler");
  await expect(page.getByTestId("belge")).toHaveCount(3);
});

test("firmanın maili biliniyorsa mailto: alıcı, konu ve gövde hazır", async ({ page }) => {
  await as(page);
  await generate(page);
  const href = (await page.getByRole("link", { name: "Mail uygulamasında aç" }).getAttribute("href"))!;
  expect(href.length).toBeLessThanOrEqual(1800);
  const u = new URL(href);
  expect(u.protocol).toBe("mailto:");
  expect(decodeURIComponent(u.pathname)).toBe("ik@acme-yazilim.example");
  expect(u.searchParams.get("subject")).toBe("Başvuru: Backend Developer");
  expect(u.searchParams.get("body")).toContain("CV'm ektedir.");
  await expect(page.getByTestId("apply-box")).toContainText("CV'yi ekle");
  await expect(page.getByTestId("apply-box").getByRole("link", { name: "CV (PDF)" })).toBeVisible();
});

test("mail yoksa ilanın kaynağına yeni sekmede bağlantı", async ({ page }) => {
  await sql`delete from company_evidence where kind = 'email'`;
  await as(page);
  await page.goto("/ilanlar/job-01");
  await expect(page.getByRole("link", { name: "Mail uygulamasında aç" })).toHaveCount(0);
  const link = page.getByTestId("apply-box").getByRole("link", { name: "Başvuru sayfasını aç: kariyer.net" });
  await expect(link).toHaveAttribute("href", "https://ilan.example/job-01");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", /noopener noreferrer/);
});

test("Başvurdum durumu 'applied' yapar; Vazgeçtim hazırlanan başvuruyu siler", async ({ page }) => {
  await as(page);
  await generate(page);
  await page.getByTestId("apply-box").getByRole("button", { name: "Vazgeçtim" }).click();
  // Sunucu eylemi bitene kadar bekle (düğme her iki durumda da görünür).
  await expect.poll(async () => (await sql`select 1 from application where user_id = ${uid}`).length).toBe(0);
  await page.getByTestId("apply-box").getByRole("button", { name: "Başvurdum" }).click();
  await expect(page.getByTestId("apply-box").getByLabel("Durum")).toHaveValue("applied");
  const [a] = await sql`select status from application where user_id = ${uid}`;
  expect(a.status).toBe("applied");
  await page.getByTestId("apply-box").getByLabel("Durum").selectOption("interview");
  await page.getByTestId("apply-box").getByRole("button", { name: "Güncelle" }).click();
  await expect(page.getByTestId("apply-box").getByLabel("Durum")).toHaveValue("interview");
});

test("gerçeği olmayan kullanıcıya açıklayıcı hata; belge üretilmez", async ({ page }) => {
  await insertUser("bos@test.local", "Boş Kişi", "member");
  await as(page, "bos@test.local");
  await page.goto("/ilanlar/job-01");
  await page.getByRole("button", { name: "Başvuru belgeleri oluştur" }).click();
  await expect(page.locator("p[role=alert]")).toContainText("Gerçekler");
  expect(await sql`select 1 from document`).toHaveLength(0);
});

test("eski adresler yönlenir: temas/takip -> İlgilendiklerim, doğrulama -> İlanlar", async ({ page }) => {
  await as(page);
  for (const p of ["/temas", "/takip", "/temas/abc"]) {
    await page.goto(p);
    await expect(page).toHaveURL(/\/ilgilendiklerim$/);
  }
  await page.goto("/dogrulama");
  await expect(page).toHaveURL(/\/ilanlar$/);
  await page.goto("/ilanlar/job-01/paket");
  await expect(page).toHaveURL(/\/ilanlar\/job-01$/);
});

test("İlanlar sekmeleri: Paket hazır yok; Başvurduklarım başvuru, İlgilenmediklerim oy tarihine göre sıralı", async ({ page }) => {
  await as(page);
  await expect(page.getByRole("link", { name: "Paket hazır" })).toHaveCount(0);
  for (const n of ["Yeni", "Tümü", "Başvurduklarım", "İlgilenmediklerim"]) await expect(page.getByRole("navigation", { name: "İlan listeleri" }).getByRole("link", { name: n })).toBeVisible();
  // job-02 daha yeni başvuruldu ama job-01 daha yeni ilan: sıra başvuru tarihine göre
  await sql`insert into application (id, user_id, job_id, status, updated_at) values ('a1', ${uid}, 'job-01', 'applied', now() - interval '2 days'), ('a2', ${uid}, 'job-02', 'applied', now())`;
  await page.goto("/ilanlar?sekme=basvurulan");
  expect(await page.getByTestId("job-card").locator("h3").allInnerTexts()).toEqual(["Senior Backend Engineer", "Backend Developer"]);
  await sql`insert into vote (id, user_id, target_type, target_id, value, updated_at) values ('v1', ${uid}, 'job', 'job-03', 'not_for_me', now() - interval '3 days'), ('v2', ${uid}, 'job', 'job-19', 'not_for_me', now())`;
  await page.goto("/ilanlar?sekme=gizlenen");
  expect(await page.getByTestId("job-card").locator("h3").allInnerTexts()).toEqual(["Frontend Developer", "Frontend Developer Intern"]);
});

test.describe("mobil", () => {
  test.use({ viewport: { width: 390, height: 800 } });
  test("alt çubuk: İlanlar · Firmalar · İlgilendiklerim · Profil", async ({ page }) => {
    await as(page);
    const nav = page.getByRole("navigation", { name: "Ana gezinme" }).last();
    await expect(nav.getByRole("link")).toHaveText(["İlanlar", "Firmalar", "İlgilendiklerim", /Profil$/]);
    await expect(nav.getByRole("link", { name: "Profil" })).toHaveAttribute("href", "/profil");
  });
});

test("yüklenen CV Belgeler'de görünür ve iner; başka kullanıcı belgeyi indiremez (404)", async ({ page, browser, request }) => {
  await as(page);
  await page.goto("/profil/gercekler");
  await page.getByText("Özgeçmişten doldur", { exact: true }).first().click(); // gerçeği olanda panel kapalı gelir
  const panel = page.getByRole("form", { name: "Özgeçmişten doldur" });
  await panel.getByLabel(/Özgeçmiş dosyası/).setInputFiles({ name: "cv.pdf", mimeType: "application/pdf", buffer: buildPdf(CV_LINES) });
  await panel.getByRole("button", { name: "Ayıkla" }).click();
  await expect(page.getByLabel("Önizleme", { exact: true })).toBeVisible();
  await page.goto("/profil/belgeler");
  const row = page.getByTestId("belge").filter({ hasText: "cv.pdf" });
  await expect(row).toContainText("Yüklenen CV");
  const href = (await row.getByRole("link", { name: "İndir" }).getAttribute("href"))!;
  const res = await page.request.get(href);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("application/pdf");
  expect((await res.body()).subarray(0, 5).toString()).toBe("%PDF-");

  await insertUser("bob@test.local", "Bob", "member");
  const other = await (await browser.newContext()).newPage();
  await as(other, "bob@test.local");
  expect((await other.request.get(href)).status()).toBe(404);
  expect((await request.get(href)).status()).toBe(401);

  await row.getByRole("button", { name: /^Sil:/ }).click();
  await expect(page.getByTestId("belge")).toHaveCount(0);
  expect((await page.request.get(href)).status()).toBe(404);
});
