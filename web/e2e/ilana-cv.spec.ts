import { expect, test } from "./fixtures";
import type { Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import mammoth from "mammoth";
import { extractText } from "unpdf";
import { PASSWORD, insertUser, login, resetDb, sql } from "./helpers";
import { seedDemo } from "./seed";

const DESC = `Fintech ekibimize backend geliştirici arıyoruz.

Aranan Nitelikler:
- En az 1 yıl deneyim
- Python ve Docker bilgisi
- Kafka ve Kubernetes deneyimi
- Lisans mezunu

Tercih Sebebi:
- Redis bilgisi`;
const SUMMARY = "Backend developer who builds APIs.";
const UI = { open: "İlana uygun CV hazırla", go: /CV.yi hazırla/ };

let uid: string;
test.beforeEach(async ({ page }) => {
  await resetDb();
  await seedDemo(sql);
  await sql`update job set description = ${DESC} where id = 'job-01'`;
  uid = await insertUser("ada@test.local", "Ada Yılmaz", "member");
  const facts = [
    ["summary", { text: SUMMARY }],
    ["experience", { company: "Örnek Yazılım", title: "Junior Backend Developer", start: "2025-01", end: "", bullets: ["Python ile API yazdım"], tech: [] }],
    ["project", { name: "Blog", tech: ["HTML"], description: "Kişisel site", bullets: [] }],
    ["project", { name: "Queue", tech: ["Python"], description: "Kuyruk servisi", bullets: [] }],
    ["skill", { category: "Araçlar", items: ["Docker", "Python"] }],
    ["education", { school: "MCBU", degree: "Bilgisayar Mühendisliği" }],
  ] as const;
  for (const [i, [kind, data]] of facts.entries()) await sql`insert into fact (id, user_id, kind, data, sort, created_at) values (${`f${i}`}, ${uid}, ${kind}, ${JSON.stringify(data)}::jsonb, ${i}, now() + ${i} * interval '1 second')`;
  await login(page, "ada@test.local", PASSWORD);
  await page.waitForURL("**/ilanlar");
});

const openDialog = async (page: Page) => {
  await page.goto("/ilanlar/job-01");
  await page.getByTestId("match-report").getByRole("button", { name: UI.open }).click();
  await expect(page.getByTestId("cv-pencere")).toBeVisible();
};
const snapshot = async () => ({
  summary: (await sql`select data, sort from fact where id = 'f0'`)[0],
  sorts: (await sql`select id, sort from fact where user_id = ${uid} order by id`).map((r) => `${r.id}:${r.sort}`),
  order: (await sql`select cv_section_order from profile where user_id = ${uid}`)[0].cv_section_order,
  count: (await sql`select count(*)::int as n from fact where user_id = ${uid}`)[0].n as number,
});
const text = async (page: Page, name: string, kind: "pdf" | "docx") => {
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name }).click()]);
  const path = (await dl.path())!;
  const buf = readFileSync(path);
  expect(dl.suggestedFilename()).toMatch(kind === "pdf" ? /\.pdf$/ : /\.docx$/);
  return kind === "pdf" ? (await extractText(new Uint8Array(buf), { mergePages: true })).text : (await mammoth.extractRawText({ buffer: buf })).value;
};

test("ilana uygun CV: sorular -> Var (kanıtlı), Var (kanıtsız), Yok -> vurgulu önizleme, puan farkı, indirme, kaydetme; genel CV bozulmaz", async ({ page }) => {
  const before = await snapshot();
  await openDialog(page);
  const box = (await page.getByTestId("cv-pencere").boundingBox())!;
  expect(Math.abs(box.width - 1280 * 0.6)).toBeLessThan(8); // ~%60 genişlik
  expect(Math.abs(box.x + box.width / 2 - 640)).toBeLessThan(4); // yatayda ortalı

  const q = (n: string) => page.getByTestId("cv-soru").filter({ hasText: n });
  await expect(page.getByTestId("cv-soru")).toHaveCount(3); // Kafka, Kubernetes, Redis
  // Kafka: Var + kanıt (Proje: Queue). Açıklayıcı küçük pencere görünür.
  await q("Kafka").getByRole("button", { name: "Var" }).click();
  await expect(page.getByTestId("cv-kanit")).toContainText("İstersen bu beceriyi nerede kullandığını seç (proje ya da iş). Seçersen CV'de o maddenin altında görünür; seçmezsen yalnızca Beceriler bölümüne eklenir.");
  await page.getByTestId("cv-kanit").getByRole("combobox").selectOption({ label: "Proje: Queue" });
  await page.getByTestId("cv-kanit").getByRole("button", { name: "Tamam" }).click();
  await expect(q("Kafka")).toContainText("“Proje: Queue” altında görünecek");
  // Kubernetes: Yok. Redis: Var, kanıtsız.
  await q("Kubernetes").getByRole("button", { name: "Yok" }).click();
  await q("Redis").getByRole("button", { name: "Var" }).click();
  await page.getByTestId("cv-kanit").getByRole("button", { name: "Tamam" }).click();
  await expect(q("Redis")).toContainText("Yalnızca Beceriler bölümüne eklenecek");
  await page.getByLabel(/Özetimi ilana göre yapay zekâ ile yeniden yaz/).check(); // varsayılan kapalı: onay yok
  await page.getByRole("button", { name: UI.go }).click();

  // Puan satırı ve döküm: pozitif fark; satır puanlarının toplamı farka eşit.
  const skor = page.getByTestId("cv-skor");
  await expect(skor).toContainText("Genel CV: %");
  const m = /Genel CV: %(\d+) → Bu ilana özel CV: %(\d+) \(\+(\d+)\)/.exec(await skor.innerText());
  expect(m, "skor satırı").not.toBeNull();
  const [b, a, d] = m!.slice(1).map(Number);
  expect(d).toBeGreaterThan(0);
  expect(a - b).toBe(d);
  const lines = await page.getByTestId("cv-dokum").locator("li").allInnerTexts();
  expect(lines.some((l) => /2 beceri eklendi/.test(l))).toBe(true);
  expect(lines.some((l) => /özet ilandaki anahtar kelimeleri içeriyor/.test(l))).toBe(true);
  expect(lines.reduce((s, l) => s + Number(/^([+−]\d+)/.exec(l)![1].replace("−", "-")), 0)).toBe(d);

  // Vurgular: eklenen beceriler yeşil, öne alınan proje ↑, yeniden yazılan özet vurgulu.
  const prev = page.getByTestId("cv-onizleme");
  await expect(prev.getByTestId("cv-ekle").filter({ hasText: "Kafka" })).toBeVisible();
  await expect(prev.getByTestId("cv-ekle").filter({ hasText: "Redis" })).toBeVisible();
  await expect(prev.getByTestId("cv-ekle").first()).toHaveCSS("background-color", "rgb(189, 240, 209)");
  await expect(prev.locator('[data-t="project"]').first()).toContainText("Queue"); // Queue, Blog'un önüne geçti
  await expect(prev.locator('[data-t="project"]').first().getByTestId("cv-yukari")).toBeVisible();
  await expect(prev.getByTestId("cv-ozet")).toContainText("Hands-on experience with");
  await expect(page.getByTestId("cv-degisiklik")).toContainText("Kafka: “Queue” altına eklendi");
  await expect(page.getByTestId("cv-degisiklik")).toContainText("Redis: Beceriler bölümüne eklendi");
  // Bölüm sırası kullanıcının sırası (özet, deneyim, beceri, proje, eğitim); eski özeti göster.
  expect(await prev.locator('[data-t="heading"]').allTextContents()).toEqual(["PROFESSIONAL SUMMARY", "PROFESSIONAL EXPERIENCE", "CORE SKILLS", "PROJECTS", "EDUCATION"]);
  await page.getByLabel("Eski özeti göster").check();
  await expect(prev.getByTestId("cv-ozet")).toHaveCount(0);
  await expect(prev).toContainText(SUMMARY);
  await expect(prev).not.toContainText("Hands-on");
  await page.getByLabel("Eski özeti göster").uncheck();

  // İndirme: PDF ve Word ilana özel içerikle.
  const pdf = await text(page, "PDF indir", "pdf");
  expect(pdf).toContain("Hands-on experience with");
  expect(pdf).toContain("Kafka");
  expect(pdf.indexOf("Queue")).toBeLessThan(pdf.indexOf("Blog"));
  const docx = await text(page, "Word indir", "docx");
  expect(docx).toContain("Kafka");
  expect(docx).toContain("Redis");

  // Kaydet: belgeler ilana bağlı yazılır.
  await page.getByRole("button", { name: "Belgelerime kaydet" }).click();
  await expect(page.getByRole("button", { name: "Kaydedildi" })).toBeDisabled();
  const docs = await sql`select kind from document where user_id = ${uid} and job_id = 'job-01' order by kind`;
  expect(docs.map((r) => r.kind)).toEqual(["cv_docx", "cv_pdf"]);
  expect((await sql`select saved_at from job_cv where user_id = ${uid} and job_id = 'job-01'`)[0].saved_at).not.toBeNull();

  // Gerçekler: yalnız "Var" denenler eklendi. Kafka -> Queue'nun teknolojileri; Redis -> yeni beceri kaydı; Kubernetes hiçbir yerde yok.
  const facts = await sql`select kind, data from fact where user_id = ${uid}`;
  expect(JSON.stringify(facts)).not.toContain("Kubernetes");
  expect(facts.find((f) => f.data.name === "Queue")!.data.tech).toEqual(["Python", "Kafka"]);
  expect(facts.find((f) => f.data.name === "Blog")!.data.tech).toEqual(["HTML"]);
  expect(facts.filter((f) => f.kind === "skill").map((f) => f.data.items)).toContainEqual(["Redis"]);
  // Genel CV'nin sırası, özeti ve bölüm sırası değişmedi.
  const after = await snapshot();
  expect(after.summary).toEqual(before.summary);
  expect(after.order).toEqual(before.order);
  expect(after.count).toBe(before.count + 1);
  expect(after.sorts.filter((x) => /^f\d:/.test(x))).toEqual(before.sorts); // eski kayıtların sırası aynı; yeni kayıt sona eklendi

  // Genel CV sayfası: özet eski, proje sırası Blog -> Queue.
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("cv-pencere")).toBeHidden();
  await page.goto("/profil/cv");
  const gen = page.getByTestId("cv-onizleme");
  await expect(gen).toContainText(SUMMARY);
  await expect(gen).not.toContainText("Hands-on");
  expect(await gen.locator('[data-t="project"]').allTextContents()).toEqual(["BlogHTML", "QueuePython, Kafka"]);

  // "Başvuru belgeleri oluştur" artık kaydedilmiş ilana özel CV'yi kullanır.
  await page.goto("/ilanlar/job-01");
  await page.getByRole("button", { name: "Belgeleri yeniden oluştur" }).click(); // kayıttan sonra belgeler var
  await expect(page).toHaveURL(/#belgeler$/);
  const gp = (await extractText(new Uint8Array(Buffer.from(await (await page.request.get((await page.getByRole("link", { name: "CV (PDF)" }).getAttribute("href"))!)).body())), { mergePages: true })).text;
  expect(gp).toContain("Hands-on experience with");
});

test("yapay zekâ hakkı biten kullanıcı: özet yeniden yazılmaz, sebebi söylenir, CV yine hazırlanır", async ({ page }) => {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(new Date());
  await sql`update profile set ai_day = ${day}::date, ai_count = 5 where user_id = ${uid}`;
  await openDialog(page);
  await page.getByTestId("cv-soru").filter({ hasText: "Kafka" }).getByRole("button", { name: "Var" }).click();
  await page.getByTestId("cv-kanit").getByRole("button", { name: "Tamam" }).click();
  await page.getByLabel(/Özetimi ilana göre yapay zekâ ile yeniden yaz/).check();
  await page.getByRole("button", { name: UI.go }).click();
  await expect(page.getByTestId("cv-not")).toContainText("hakkın doldu");
  await expect(page.getByTestId("cv-ozet")).toHaveCount(0);
  await expect(page.getByLabel("Eski özeti göster")).toHaveCount(0);
  await expect(page.getByTestId("cv-skor")).toContainText(/\(\+\d+\)/);
});

test("pencere: Esc ve arka plana tıklama kapatır; odak pencere içinde kalır; kapatma düğmesi", async ({ page }) => {
  await openDialog(page);
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => !!document.activeElement?.closest('[data-testid="cv-pencere"], [data-testid="cv-kanit"]'))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("cv-pencere")).toBeHidden();
  await page.getByRole("button", { name: UI.open }).click();
  await page.mouse.click(5, 5); // arka plan
  await expect(page.getByTestId("cv-pencere")).toBeHidden();
  await page.getByRole("button", { name: UI.open }).click();
  await page.getByRole("button", { name: "Pencereyi kapat" }).click();
  await expect(page.getByTestId("cv-pencere")).toBeHidden();
});

test("Profil > Genel CV: her üyede gerçeklerden önizleme ve PDF/Word indirme; gerçeği olmayanda boş durum", async ({ page }) => {
  await page.goto("/profil/hesap");
  await page.getByRole("link", { name: "Genel CV" }).click();
  await expect(page).toHaveURL(/\/profil\/cv$/);
  await expect(page.getByTestId("cv-onizleme")).toContainText("Ada Yılmaz");
  await expect(page.getByTestId("cv-onizleme")).toContainText(SUMMARY);
  expect(await text(page, "PDF indir", "pdf")).toContain("Ada Yılmaz");
  expect(await text(page, "Word indir", "docx")).toContain(SUMMARY);
  await sql`delete from fact where user_id = ${uid}`;
  await page.goto("/profil/cv");
  await expect(page.getByText("Genel CV'n henüz boş.")).toBeVisible();
  expect((await page.request.get("/api/cv?f=pdf")).status()).toBe(404);
  expect((await page.request.get("/api/cv?f=zip")).status()).toBe(400);
});
