import { expect, test } from "./fixtures";
import type { Page } from "@playwright/test";
import { buildDocx, buildPdf, CV_LINES } from "./cv-fixtures";
import { PASSWORD, insertUser, login, resetDb, sql } from "./helpers";

let uid: string;
test.beforeEach(async ({ page }) => {
  await resetDb();
  uid = await insertUser("cv@test.local", "CV Kişi", "member");
  await login(page, "cv@test.local", PASSWORD);
  await page.waitForURL((u) => !u.pathname.startsWith("/giris"));
  await page.goto("/profil/gercekler");
});

const panel = (page: Page) => page.getByRole("form", { name: "Özgeçmişten doldur" });
const kinds = async () => (await sql`select kind, data from fact where user_id = ${uid} order by kind`) as unknown as { kind: string; data: Record<string, unknown> }[];

test("PDF yükle, önizle, birini işaretsiz bırak, ekle; yalnız seçilenler kaydedilir", async ({ page }) => {
  await panel(page).getByLabel(/Özgeçmiş dosyası/).setInputFiles({ name: "cv.pdf", mimeType: "application/pdf", buffer: buildPdf(CV_LINES) });
  await panel(page).getByRole("button", { name: "Ayıkla" }).click();
  const prev = page.getByLabel("Önizleme", { exact: true });
  await expect(prev.getByText("Backend Developer · Acme Software", { exact: true })).toBeVisible();
  expect(await kinds()).toHaveLength(0); // önizleme hiçbir şey kaydetmez
  await page.screenshot({ path: process.env.CV_SHOT ?? "/tmp/cv-onizleme-light.png", fullPage: true });

  await prev.getByRole("checkbox", { name: /PostgreSQL/ }).click();
  // satır içi düzenleme
  await prev.getByRole("button", { name: /^Düzenle: Backend Developer/ }).click();
  await prev.locator('input[id$="-title"][value="Backend Developer"]').fill("Senior Backend Developer");
  await prev.getByRole("button", { name: "Seçilenleri ekle (6)" }).click();
  await expect(page.getByRole("status")).toHaveText("6 gerçek eklendi.");
  await expect(page.getByText("Senior Backend Developer · Acme Software")).toBeVisible();

  const rows = await kinds();
  expect(rows.map((r) => r.kind).sort()).toEqual(["contact", "education", "experience", "link", "skill", "summary"]);
  expect(rows.find((r) => r.kind === "contact")!.data).toMatchObject({ email: "ada@example.com" });
  expect(rows.find((r) => r.kind === "experience")!.data).toMatchObject({ company: "Acme Software", title: "Senior Backend Developer", start: "2022-06", end: "" });
  expect(rows.find((r) => r.kind === "skill")!.data).toMatchObject({ category: "Languages", items: ["TypeScript", "Python"] });
  expect(JSON.stringify(rows)).not.toContain("PostgreSQL");
});

test("Word (.docx) yüklenir; aynı içerik ikinci kez eklenmez (kopya koruması)", async ({ page }) => {
  const send = async () => {
    await panel(page).getByLabel(/Özgeçmiş dosyası/).setInputFiles({ name: "cv.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer: await buildDocx(CV_LINES) });
    await panel(page).getByRole("button", { name: "Ayıkla" }).click();
  };
  await send();
  await page.getByRole("button", { name: /^Seçilenleri ekle/ }).click();
  await expect(page.getByRole("status")).toContainText("gerçek eklendi");
  const n = (await kinds()).length;
  expect(n).toBeGreaterThan(4);
  await send();
  await expect(panel(page).getByRole("alert")).toContainText("zaten gerçeklerinde var");
  expect(await kinds()).toHaveLength(n);
});

test("yanlış tür reddedilir: uzantısı pdf olan düz metin ve .txt", async ({ page }) => {
  for (const f of [{ name: "sahte.pdf", mimeType: "application/pdf", buffer: Buffer.from("bu bir pdf degil") }, { name: "cv.txt", mimeType: "text/plain", buffer: Buffer.from("Experience") }]) {
    await panel(page).getByLabel(/Özgeçmiş dosyası/).setInputFiles(f);
    await panel(page).getByRole("button", { name: "Ayıkla" }).click();
    await expect(panel(page).getByRole("alert")).toContainText("Yalnızca PDF veya Word");
  }
  expect(await kinds()).toHaveLength(0);
});

test("metin yapıştır: eksik zorunlu alan eklemeyi engeller, düzeltince eklenir", async ({ page }) => {
  await panel(page).getByLabel("ya da metni yapıştır").fill("Experience\nFoo Ltd. | 2021 - 2022\n- Did things\nLanguages\nEnglish (B2)");
  await panel(page).getByRole("button", { name: "Ayıkla" }).click();
  const prev = page.getByLabel("Önizleme", { exact: true });
  const add = prev.getByRole("button", { name: /^Seçilenleri ekle/ });
  await expect(add).toBeDisabled(); // pozisyon yok
  await expect(prev.getByText(/Pozisyon/).first()).toBeVisible();
  await prev.getByRole("button", { name: /^Düzenle/ }).first().click();
  await page.locator("#cv-0-title").fill("Destek");
  await expect(add).toBeEnabled();
  await add.click();
  await expect(page.getByRole("status")).toContainText("2 gerçek eklendi");
  expect((await kinds()).map((r) => r.kind)).toEqual(["experience", "language"]);
});

test("boş gönderim hata verir", async ({ page }) => {
  await panel(page).getByRole("button", { name: "Ayıkla" }).click();
  await expect(panel(page).getByRole("alert")).toContainText("Bir dosya seç");
});
