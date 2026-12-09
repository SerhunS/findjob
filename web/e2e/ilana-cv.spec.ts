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
    ["project", { name: "Queue", tech: ["Python"], description: "Kuyruk servisi", bullets: ["Mesajları işledim"] }],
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
  // Henüz cevaplanmadıysa "Nerede kullandın?" yok. Kafka: Var -> aynı kartta seçim açılır (açılır pencere yok), kanıt: Proje: Queue.
  await expect(page.getByTestId("cv-kanit")).toHaveCount(0);
  await q("Kafka").getByRole("button", { name: "Var" }).click();
  await expect(q("Kafka").getByTestId("cv-kanit")).toContainText("Nerede kullandın? (isteğe bağlı)");
  await expect(page.locator("[data-radix-popper-content-wrapper]")).toHaveCount(0);
  await q("Kafka").getByRole("combobox", { name: "Nerede kullandın? (isteğe bağlı)" }).selectOption({ label: "Proje: Queue" });
  await expect(q("Kafka")).toContainText("“Proje: Queue” altında görünecek");
  // Kubernetes: Yok (seçim açılmaz). Redis: klavyeyle Var -> Tab Tab ile seçime ulaşılır; kanıtsız.
  await q("Kubernetes").getByRole("button", { name: "Yok" }).click();
  await expect(q("Kubernetes").getByTestId("cv-kanit")).toHaveCount(0);
  await q("Redis").getByRole("button", { name: "Var" }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(q("Redis").getByRole("combobox")).toBeFocused();
  await expect(q("Redis")).toContainText("Yalnızca Beceriler bölümüne eklenecek");
  await page.getByLabel(/ilana göre yapay zekâ ile uyarla/).check(); // varsayılan kapalı: onay yok
  await page.getByRole("button", { name: UI.go }).click();

  // Puan satırı ve döküm: pozitif fark; satır puanlarının toplamı farka eşit.
  const skor = page.getByTestId("cv-skor");
  await expect(page.getByText("Neler değişti")).toHaveCount(0); // metin listesi yok; değişiklikler önizlemede
  await expect(page.getByTestId("cv-dokum")).toBeHidden(); // döküm kapalı <details> içinde
  await page.getByTestId("cv-detay").getByText("Puan nereden geldi?").click();
  await expect(skor).toContainText("Genel CV: %");
  const m = /Genel CV: %(\d+) → Bu ilana özel CV: %(\d+) \(\+(\d+)\)/.exec(await skor.innerText());
  expect(m, "skor satırı").not.toBeNull();
  const [b, a, d] = m!.slice(1).map(Number);
  expect(d).toBeGreaterThan(0);
  expect(a - b).toBe(d);
  const lines = await page.getByTestId("cv-dokum").locator("li").allInnerTexts();
  expect(lines.some((l) => /2 beceri eklendi/.test(l))).toBe(true);
  expect(lines.some((l) => /özet ilandaki anahtar kelimeleri içeriyor/.test(l))).toBe(true);
  expect(lines.some((l) => /maddeler ilana göre uyarlandı/.test(l))).toBe(true);
  expect(lines.reduce((s, l) => s + Number(/^([+−]\d+)/.exec(l)![1].replace("−", "-")), 0)).toBe(d);

  // Vurgular: eklenen beceriler yeşil, öne alınan proje ↑, yeniden yazılan özet vurgulu.
  const prev = page.getByTestId("cv-onizleme");
  await expect(prev.getByTestId("cv-ekle").filter({ hasText: "Kafka" })).toBeVisible();
  await expect(prev.getByTestId("cv-ekle").filter({ hasText: "Redis" })).toBeVisible();
  await expect(prev.getByTestId("cv-ekle").first()).toHaveCSS("background-color", "rgb(189, 240, 209)");
  await expect(prev.locator('[data-t="project"]').first()).toContainText("Queue"); // Queue, Blog'un önüne geçti
  await expect(prev.locator('[data-t="project"]').first().getByTestId("cv-yukari")).toBeVisible();
  await expect(prev.getByTestId("cv-ozet")).toContainText("Hands-on experience with");
  // Yeniden yazılan madde (kayıttaki Python madde sonuna eklendi) yeşil; metinde uydurma beceri yok.
  const yazilan = prev.getByTestId("cv-degisen");
  await expect(yazilan).toHaveCount(1);
  await expect(yazilan).toHaveText("Kuyruk servisi, using Python");
  await expect(yazilan).toHaveCSS("background-color", "rgb(189, 240, 209)");
  await expect(prev).not.toContainText("Kubernetes");
  // Bölüm sırası kullanıcının sırası (özet, deneyim, beceri, proje, eğitim).
  expect(await prev.locator('[data-t="heading"]').allTextContents()).toEqual(["PROFESSIONAL SUMMARY", "PROFESSIONAL EXPERIENCE", "CORE SKILLS", "PROJECTS", "EDUCATION"]);
  // Köşedeki düğme: eski (genel) CV <-> yeni CV.
  const toggle = page.getByTestId("cv-eski-yeni");
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(toggle).toHaveText("Eski CV’yi göster");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(toggle).toHaveText("Yeni CV’yi göster");
  await expect(prev).toContainText(SUMMARY);
  await expect(prev).not.toContainText("Hands-on");
  await expect(prev).not.toContainText("using Python");
  await expect(prev.getByTestId("cv-ozet")).toHaveCount(0);
  await expect(prev.getByTestId("cv-degisen")).toHaveCount(0);
  await expect(prev.getByTestId("cv-ekle")).toHaveCount(0);
  await expect(prev.getByTestId("cv-yukari")).toHaveCount(0);
  expect(await prev.locator('[data-t="project"]').allTextContents()).toEqual(["BlogHTML", "QueuePython"]); // genel CV: uyarlanmamış, Kafka henüz yok (Var cevabından önceki hâl)
  await toggle.click();
  await expect(prev.getByTestId("cv-degisen")).toHaveCount(1);
  await expect(prev.getByTestId("cv-ozet")).toBeVisible();

  // İndirme: PDF ve Word ilana özel içerikle.
  const pdf = await text(page, "PDF indir", "pdf");
  expect(pdf).toContain("Hands-on experience with");
  expect(pdf).toContain("Kafka");
  expect(pdf).toContain("Kuyruk servisi, using Python");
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
  await page.getByLabel(/ilana göre yapay zekâ ile uyarla/).check();
  await page.getByRole("button", { name: UI.go }).click();
  await expect(page.getByTestId("cv-not")).toContainText("hakkın doldu");
  await expect(page.getByTestId("cv-ozet")).toHaveCount(0);
  await expect(page.getByTestId("cv-degisen")).toHaveCount(0); // metinler yeniden yazılmadı
  await expect(page.getByTestId("cv-eski-yeni")).toBeVisible();
  await expect(page.getByTestId("cv-skor")).toContainText(/\(\+\d+\)/);
});

test("dar ekran: 'Nerede kullandın?' seçimi kartın içinde kalır, pencere taşmaz", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await openDialog(page);
  const card = page.getByTestId("cv-soru").filter({ hasText: "Kafka" });
  await card.getByRole("button", { name: "Var" }).click();
  const sel = card.getByRole("combobox");
  await expect(sel).toBeVisible();
  const [c, s, w] = await Promise.all([card.boundingBox(), sel.boundingBox(), page.getByTestId("cv-pencere").boundingBox()]);
  expect(s!.x).toBeGreaterThanOrEqual(c!.x);
  expect(s!.x + s!.width).toBeLessThanOrEqual(c!.x + c!.width + 1);
  expect(w!.x + w!.width).toBeLessThanOrEqual(375);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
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

test("CV önizlemesinde bölüm seç + taşı: düğme, Alt+ok, sürükle; sıra bu ilana kaydolur, yeniden uyarlamada korunur, sıfırlanır; genel CV ve gerçekler değişmez", async ({ page }) => {
  const before = await snapshot();
  await openDialog(page);
  await page.getByRole("button", { name: UI.go }).click();
  const prev = page.getByTestId("cv-onizleme");
  const heads = () => prev.locator('[data-t="heading"]').allTextContents();
  const sec = (k: string) => prev.locator(`[data-testid="cv-bolum"][data-section="${k}"]`);
  await expect(prev.getByTestId("cv-bolum")).toHaveCount(5);
  await expect(prev.getByTestId("cv-bolum-yukari")).toHaveCount(0); // seçilmeden düğme yok

  // Seç + düğmeyle taşı: Projeler Deneyim'in üstüne.
  await sec("project").click();
  await expect(sec("project")).toHaveAttribute("data-selected", "true");
  await expect(sec("project")).toHaveCSS("outline-style", "solid");
  await prev.getByRole("button", { name: "Yukarı taşı" }).click();
  await prev.getByRole("button", { name: "Yukarı taşı" }).click();
  expect(await heads()).toEqual(["PROFESSIONAL SUMMARY", "PROJECTS", "PROFESSIONAL EXPERIENCE", "CORE SKILLS", "EDUCATION"]);
  await expect(prev.getByRole("button", { name: "Yukarı taşı" })).toBeEnabled();
  // Klavye: seçili bölümde Alt+↓ (odak taşınan bölümde kalır).
  await sec("project").focus();
  await page.keyboard.press("Alt+ArrowDown");
  expect(await heads()).toEqual(["PROFESSIONAL SUMMARY", "PROFESSIONAL EXPERIENCE", "PROJECTS", "CORE SKILLS", "EDUCATION"]);
  await expect(sec("project")).toBeFocused();
  await page.keyboard.press("Alt+ArrowUp");
  expect(await heads()).toEqual(["PROFESSIONAL SUMMARY", "PROJECTS", "PROFESSIONAL EXPERIENCE", "CORE SKILLS", "EDUCATION"]);
  // Sürükle-bırak: Eğitim'i Özet'in üstüne.
  await sec("education").dragTo(sec("summary"));
  expect((await heads())[0]).toBe("EDUCATION");
  await expect(sec("education")).toHaveAttribute("data-selected", "true"); // sürüklenen bölüm seçili kalır
  await prev.getByRole("button", { name: "Aşağı taşı" }).click();
  expect(await heads()).toEqual(["PROFESSIONAL SUMMARY", "EDUCATION", "PROJECTS", "PROFESSIONAL EXPERIENCE", "CORE SKILLS"]);

  // Eski CV salt okunur ve genel sırada.
  await page.getByTestId("cv-eski-yeni").click();
  await expect(prev.getByTestId("cv-bolum")).toHaveCount(0);
  await expect(prev.getByRole("button", { name: "Yukarı taşı" })).toHaveCount(0);
  expect(await heads()).toEqual(["PROFESSIONAL SUMMARY", "PROFESSIONAL EXPERIENCE", "CORE SKILLS", "PROJECTS", "EDUCATION"]);
  await page.getByTestId("cv-eski-yeni").click();
  await expect(page.getByTestId("cv-skor")).toContainText("Genel CV: %"); // puan satırı yerinde, sıralama onu değiştirmez

  // Yeniden aç + yeniden hazırla: sıra korunur; indirilen PDF/Word aynı sırada.
  await page.reload();
  await openDialog(page);
  await page.getByRole("button", { name: UI.go }).click();
  await expect(prev.getByTestId("cv-bolum")).toHaveCount(5);
  expect(await heads()).toEqual(["PROFESSIONAL SUMMARY", "EDUCATION", "PROJECTS", "PROFESSIONAL EXPERIENCE", "CORE SKILLS"]);
  for (const [name, kind] of [["PDF indir", "pdf"], ["Word indir", "docx"]] as const) {
    const t = await text(page, name, kind);
    expect(t.indexOf("EDUCATION")).toBeLessThan(t.indexOf("PROJECTS"));
    expect(t.indexOf("PROJECTS")).toBeLessThan(t.indexOf("PROFESSIONAL EXPERIENCE"));
  }
  // Genel CV sırası ve gerçekler değişmedi.
  expect(await snapshot()).toEqual(before);

  // Varsayılan sıraya dön.
  await page.getByTestId("cv-bolum-sifirla").click();
  await expect(page.getByTestId("cv-bolum-sifirla")).toHaveCount(0);
  expect(await heads()).toEqual(["PROFESSIONAL SUMMARY", "PROFESSIONAL EXPERIENCE", "CORE SKILLS", "PROJECTS", "EDUCATION"]);
  expect(await snapshot()).toEqual(before);
});
