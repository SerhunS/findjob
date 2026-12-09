import { expect, test } from "./fixtures";
import type { Page } from "@playwright/test";
import mammoth from "mammoth";
import { extractText } from "unpdf";
import { PASSWORD, insertUser, login, resetDb, sql } from "./helpers";
import { seedDemo } from "./seed";

let uid: string;
test.beforeEach(async ({ page }) => {
  await resetDb();
  await seedDemo(sql);
  uid = await insertUser("ada@test.local", "Ada Yılmaz", "member");
  const facts = [
    ["summary", { text: "Backend odaklı mühendis." }],
    ["experience", { company: "Örnek Yazılım", title: "Geliştirici", start: "2022-06", end: "", bullets: ["API yazdım"] }],
    ["project", { name: "Proje Alfa", tech: ["Go"], description: "", bullets: [] }],
    ["project", { name: "Proje Beta", tech: ["Rust"], description: "", bullets: [] }],
  ] as const;
  for (const [i, [kind, data]] of facts.entries()) await sql`insert into fact (id, user_id, kind, data, created_at) values (${`f${i}`}, ${uid}, ${kind}, ${JSON.stringify(data)}::jsonb, now() + ${i} * interval '1 second')`;
  await login(page, "ada@test.local", PASSWORD);
  await page.waitForURL("**/ilanlar");
  await page.goto("/profil/gercekler");
});

const heads = (page: Page) => page.locator('[data-testid="cv-onizleme"] [data-t="heading"]').allTextContents();
const projects = (page: Page) => page.locator('[data-testid="cv-onizleme"] [data-t="project"]').allTextContents();
const idx = (text: string, ...s: string[]) => s.map((x) => text.indexOf(x));
const ascending = (a: number[]) => a.every((x, i) => x >= 0 && (i === 0 || x > a[i - 1]));

test("canlı önizleme: ad ve bölümler şablon sırasıyla görünür", async ({ page }) => {
  const prev = page.getByTestId("cv-onizleme");
  await expect(prev).toContainText("Ada Yılmaz");
  expect(await heads(page)).toEqual(["PROFESSIONAL SUMMARY", "PROFESSIONAL EXPERIENCE", "PROJECTS"]);
  await expect(prev.getByLabel("CV sayfası")).toHaveCSS("background-color", "rgb(255, 255, 255)");
});

test("klavye düğmeleri: Projeler Deneyim'in üstüne taşınır, önizleme değişir, sunucuda kalır; PDF ve Word aynı sırada", async ({ page }) => {
  await page.getByRole("button", { name: "Projeler bölümünü yukarı taşı" }).click();
  await page.getByRole("button", { name: "Projeler bölümünü yukarı taşı" }).click();
  await expect(page.locator("[aria-live=polite].sr-only")).toHaveText("Projeler bölümü 1. sıraya taşındı");
  await expect.poll(() => heads(page)).toEqual(["PROJECTS", "PROFESSIONAL SUMMARY", "PROFESSIONAL EXPERIENCE"]);
  await expect.poll(async () => (await sql`select cv_section_order from profile where user_id = ${uid}`)[0].cv_section_order?.[0]).toBe("project");
  await page.reload();
  expect(await heads(page)).toEqual(["PROJECTS", "PROFESSIONAL SUMMARY", "PROFESSIONAL EXPERIENCE"]);
  await expect(page.getByRole("button", { name: "Projeler bölümünü yukarı taşı" })).toBeDisabled();

  await page.goto("/ilanlar/job-01");
  await page.getByRole("button", { name: "Başvuru belgeleri oluştur" }).click();
  await expect(page).toHaveURL(/#belgeler$/);
  const get = async (name: string) => Buffer.from(await (await page.request.get((await page.getByRole("link", { name }).getAttribute("href"))!)).body());
  const docx = (await mammoth.extractRawText({ buffer: await get("CV (Word)") })).value;
  expect(ascending(idx(docx, "PROJECTS", "PROFESSIONAL SUMMARY", "PROFESSIONAL EXPERIENCE"))).toBe(true);
  const pdf = (await extractText(new Uint8Array(await get("CV (PDF)")), { mergePages: true })).text;
  expect(ascending(idx(pdf, "PROJECTS", "PROFESSIONAL SUMMARY", "PROFESSIONAL EXPERIENCE"))).toBe(true);
});

test("sürükle-bırak: Proje Beta, Proje Alfa'nın önüne taşınır ve kalıcı olur; belge de bu sırayı izler", async ({ page }) => {
  expect(await projects(page)).toEqual(["Proje AlfaGo", "Proje BetaRust"]);
  await page.getByTestId("gercek-satiri").filter({ hasText: "Proje Beta" }).getByTestId("tutamac").dragTo(page.getByTestId("gercek-satiri").filter({ hasText: "Proje Alfa" }));
  await expect.poll(() => projects(page)).toEqual(["Proje BetaRust", "Proje AlfaGo"]);
  await expect.poll(async () => (await sql`select id from fact where user_id = ${uid} order by sort, created_at`).map((r) => r.id)).toEqual(["f0", "f1", "f3", "f2"]);
  await page.reload();
  expect(await projects(page)).toEqual(["Proje BetaRust", "Proje AlfaGo"]);

  await page.goto("/ilanlar/job-01");
  await page.getByRole("button", { name: "Başvuru belgeleri oluştur" }).click();
  await expect(page).toHaveURL(/#belgeler$/);
  const body = await (await page.request.get((await page.getByRole("link", { name: "CV (Word)" }).getAttribute("href"))!)).body();
  const docx = (await mammoth.extractRawText({ buffer: Buffer.from(body) })).value;
  expect(ascending(idx(docx, "Proje Beta", "Proje Alfa"))).toBe(true);
});
