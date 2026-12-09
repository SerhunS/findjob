import { expect, test } from "./fixtures";
import type { Page } from "@playwright/test";
import { buildDocx, buildPdf, CV_LINES } from "./cv-fixtures";
import { PASSWORD, insertUser, login, resetDb, sql } from "./helpers";

// 390 genişlikte dokunmatik telefon: "Özgeçmişten doldur" akışı baştan sona.
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

let uid: string;
test.beforeEach(async ({ page }) => {
  await resetDb();
  uid = await insertUser("cvm@test.local", "CV Mobil", "member");
  await login(page, "cvm@test.local", PASSWORD);
  await page.waitForURL((u) => !u.pathname.startsWith("/giris"));
  await page.goto("/profil/gercekler");
});

const panel = (page: Page) => page.getByRole("form", { name: "Özgeçmişten doldur" });
const file = (page: Page, f: { name: string; mimeType: string; buffer: Buffer }) => panel(page).getByLabel(/Özgeçmiş dosyası/).setInputFiles(f);
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
const count = async () => (await sql`select count(*)::int as n from fact where user_id = ${uid}`)[0].n as number;

test("PDF yükle -> önizle -> ekle; Ayıkla birincil düğme, taşma yok", async ({ page }) => {
  await noOverflow(page);
  const btn = panel(page).getByRole("button", { name: "Ayıkla" });
  await expect(btn).toHaveClass(/bg-accent/);
  await file(page, { name: "cv.pdf", mimeType: "application/pdf", buffer: buildPdf(CV_LINES) });
  await btn.tap();
  const prev = page.getByLabel("Önizleme", { exact: true });
  await expect(prev.getByText("Backend Developer · Acme Software", { exact: true })).toBeVisible();
  await noOverflow(page);
  await prev.getByRole("button", { name: /^Seçilenleri ekle/ }).tap();
  await expect(page.getByRole("status")).toContainText("gerçek eklendi");
  expect(await count()).toBeGreaterThan(4);
  await expect(page.getByTestId("tamamlanma")).toContainText("Özet ✓");
  await expect(page.getByRole("button", { name: "Özeti düzenle" })).toBeVisible();
});

test("DOCX yüklenir; metin yapıştırma çalışır", async ({ page }) => {
  await file(page, { name: "cv.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer: await buildDocx(CV_LINES) });
  await panel(page).getByRole("button", { name: "Ayıkla" }).tap();
  await expect(page.getByLabel("Önizleme", { exact: true }).getByText("Backend Developer · Acme Software", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Vazgeç" }).tap();
  await panel(page).getByLabel("ya da metni yapıştır").fill("Experience\nFoo Ltd. - Destek Uzmanı\n2021 - 2022\n- Did things");
  await panel(page).getByRole("button", { name: "Ayıkla" }).tap();
  await expect(page.getByLabel("Önizleme", { exact: true })).toBeVisible();
});

test("hata mesajları: büyük dosya, yanlış tür, resim-only PDF", async ({ page }) => {
  await file(page, { name: "cv.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(5 * 1024 * 1024 + 10, 0x20) });
  await panel(page).getByRole("button", { name: "Ayıkla" }).tap();
  await expect(panel(page).getByRole("alert")).toContainText("çok büyük");
  await file(page, { name: "cv.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
  await panel(page).getByRole("button", { name: "Ayıkla" }).tap();
  await expect(panel(page).getByRole("alert")).toContainText("Yalnızca PDF veya Word");
  await file(page, { name: "scan.pdf", mimeType: "application/pdf", buffer: buildPdf([], "0.8 g 50 50 300 400 re f") });
  await panel(page).getByRole("button", { name: "Ayıkla" }).tap();
  await expect(panel(page).getByRole("alert")).toContainText("Metin bulunamadı; taranmış (resim) PDF olabilir, metni yapıştır");
  expect(await count()).toBe(0);
});
