import { expect, test } from "./fixtures";
import type { Page } from "@playwright/test";
import { PASSWORD, insertUser, login, resetDb, sql } from "./helpers";
import { seedDemo } from "./seed";

let uid: string;
test.beforeEach(async () => {
  await resetDb();
  await seedDemo(sql);
  uid = await insertUser("ada@test.local", "Ada Yılmaz", "member");
  const facts = [
    ["experience", { company: "Örnek Yazılım", title: "Geliştirici", start: "2022-06", end: "", bullets: ["API yazdım"] }],
    ["skill", { category: "Diller", items: ["TypeScript", "PostgreSQL"] }],
  ] as const;
  for (const [i, [kind, data]] of facts.entries()) await sql`insert into fact (id, user_id, kind, data) values (${`f${i}`}, ${uid}, ${kind}, ${JSON.stringify(data)}::jsonb)`;
});
async function as(page: Page) {
  await login(page, "ada@test.local", PASSWORD);
  await page.waitForURL("**/ilanlar");
}

test("kariyer sayfası bağlantısı + İK e-postası: belgeler hazırlanır, mailto ve CV indirme çalışır", async ({ page }) => {
  await sql`insert into company_evidence (id, company_id, kind, value) values ('ev-k', 'c-acme', 'careers', 'https://acme-yazilim.example/kariyer'), ('ev-i', 'c-acme', 'email', 'info@acme-yazilim.example')`;
  await as(page);
  await page.goto("/firmalar/c-acme");
  const box = page.getByTestId("general-apply");
  const career = box.getByRole("link", { name: "Kariyer sayfasını aç (yeni sekme)" });
  await expect(career).toHaveAttribute("href", "https://acme-yazilim.example/kariyer");
  await expect(career).toHaveAttribute("target", "_blank");
  await expect(box.getByRole("link", { name: "Mail uygulamasında aç" })).toHaveCount(0);
  await box.getByRole("button", { name: "Genel başvuru belgelerini hazırla" }).click();
  const mailto = box.getByRole("link", { name: "Mail uygulamasında aç" });
  await expect(mailto).toBeVisible();
  const u = new URL((await mailto.getAttribute("href"))!);
  expect(decodeURIComponent(u.pathname)).toBe("ik@acme-yazilim.example"); // İK adresi info@'ya tercih edilir
  expect(u.searchParams.get("subject")).toBe("Genel başvuru: Acme Yazılım");
  const body = u.searchParams.get("body")!;
  expect(body).toContain("genel başvurumu");
  expect(body).toContain("CV'm ektedir.");
  expect(body.split(/\s+/).length).toBeLessThanOrEqual(120);
  const pdf = await page.request.get((await box.getByRole("link", { name: "CV (PDF)" }).getAttribute("href"))!);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  const docs = await sql`select kind, job_id, company_id from document where user_id = ${uid} order by kind`;
  expect(docs.map((d) => d.kind)).toEqual(["cv_docx", "cv_pdf", "mail"]);
  expect(docs.every((d) => d.job_id === null && d.company_id === "c-acme")).toBe(true);
  await box.screenshot({ path: process.env.G7_SHOT_CO ?? "/tmp/g7-firma.png" });

  await page.getByRole("button", { name: "Hedef firma" }).first().click();
  await expect(page.getByRole("button", { name: "Hedeflerimde" }).first()).toHaveAttribute("aria-pressed", "true");
  await page.goto("/ilgilendiklerim?sekme=firmalar");
  const row = page.getByTestId("interest-company");
  await expect(row.getByTestId("general-apply").getByRole("link", { name: "Mail uygulamasında aç" })).toBeVisible();
  await expect(row.getByRole("link", { name: "CV (PDF)" })).toBeVisible();
  await expect(row.getByRole("link", { name: "Kariyer sayfasını aç (yeni sekme)" })).toBeVisible();
});

test("kanıtı olmayan firma 'Önce doğrula' gösterir; yalnız kariyer sayfası varsa mail yok; gerçeksiz kullanıcı hata alır", async ({ page }) => {
  await sql`delete from company_evidence where company_id in ('c-bos', 'c-birlik')`;
  await sql`insert into company_evidence (id, company_id, kind, value) values ('ev-k2', 'c-birlik', 'careers', 'https://birlik-teknoloji.example/careers')`;
  await as(page);
  await page.goto("/firmalar/c-bos");
  const box = page.getByTestId("general-apply");
  await expect(box).toContainText("Önce doğrula");
  await expect(box.getByRole("link", { name: "Doğrulama bölümünde" })).toHaveAttribute("href", "#dogrula");
  await page.goto("/firmalar/c-birlik");
  await expect(page.getByTestId("general-apply").getByRole("link", { name: "Kariyer sayfasını aç (yeni sekme)" })).toBeVisible();
  await expect(page.getByTestId("general-apply").getByRole("button")).toHaveCount(0);

  await sql`delete from fact`;
  await page.goto("/firmalar/c-acme");
  await page.getByRole("button", { name: "Genel başvuru belgelerini hazırla" }).click();
  await expect(page.getByTestId("general-apply").getByRole("alert")).toContainText("Gerçekler");
});
