import { expect, test } from "@playwright/test";
import { PASSWORD, SETUP_TOKEN, resetDb, signUp, sql, userCount } from "./helpers";

test.beforeEach(async () => {
  await resetDb({ admin: false });
});

const NEW = { name: "Serhun Test", email: "serhun@test.local", password: PASSWORD };

async function fill(page: import("@playwright/test").Page, email = NEW.email) {
  await page.locator("#name").fill(NEW.name);
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(NEW.password);
}

test.describe("/kurulum", () => {
  test("token yok ya da yanlışsa 404", async ({ request }) => {
    expect((await request.get("/kurulum")).status()).toBe(404);
    expect((await request.get("/kurulum?token=")).status()).toBe(404);
    expect((await request.get("/kurulum?token=yanlis")).status()).toBe(404);
    expect((await request.get(`/kurulum?token=${SETUP_TOKEN}x`)).status()).toBe(404);
    expect((await request.get(`/kurulum?token=${SETUP_TOKEN.slice(0, -1)}`)).status()).toBe(404);
    expect((await request.get(`/kurulum?token=${SETUP_TOKEN}&token=${SETUP_TOKEN}`)).status()).toBe(404);
    expect(await userCount()).toBe(0);
  });

  test("doğru token ve 0 kullanıcı: admin oluşur ve /admin'e girilir", async ({ page }) => {
    await page.goto(`/kurulum?token=${SETUP_TOKEN}`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Admin hesabını oluştur");
    await fill(page);
    await page.getByRole("button", { name: "Admin hesabını oluştur" }).click();
    await page.waitForURL("**/admin/davetler");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("linkleri");
    const rows = await sql`select email, role from "user"`;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ email: NEW.email, role: "admin" });
    await page.goto("/admin");
    await page.waitForURL("**/admin/davetler");
  });

  test("ikinci deneme 404; sayfa kapanır", async ({ page, request }) => {
    await page.goto(`/kurulum?token=${SETUP_TOKEN}`);
    await fill(page);
    await page.getByRole("button", { name: "Admin hesabını oluştur" }).click();
    await page.waitForURL("**/admin/davetler");
    expect((await request.get(`/kurulum?token=${SETUP_TOKEN}`)).status()).toBe(404);
    const res = await page.goto(`/kurulum?token=${SETUP_TOKEN}`);
    expect(res?.status()).toBe(404);
  });

  test("form açıkken kurulum kapanırsa gönderim reddedilir", async ({ page }) => {
    await page.goto(`/kurulum?token=${SETUP_TOKEN}`);
    await fill(page);
    await sql`insert into "user" (id, name, email, role) values ('baska', 'Başka', 'baska@test.local', 'member')`;
    await page.getByRole("button", { name: "Admin hesabını oluştur" }).click();
    await expect(page.locator("#ana-icerik [role=alert]")).toContainText("Kurulum kapalı");
    expect(await userCount()).toBe(1);
    expect(await sql`select 1 from "user" where role = 'admin'`).toHaveLength(0);
  });

  test("eşzamanlı iki deneme: yalnız bir admin", async ({ browser }) => {
    const pages = await Promise.all(
      [1, 2].map(async (i) => {
        const ctx = await browser.newContext({ baseURL: `http://localhost:${process.env.E2E_PORT ?? 3100}` });
        const p = await ctx.newPage();
        await p.goto(`/kurulum?token=${SETUP_TOKEN}`);
        await fill(p, `kisi${i}@test.local`);
        return p;
      }),
    );
    await Promise.all(pages.map((p) => p.getByRole("button", { name: "Admin hesabını oluştur" }).click()));
    await Promise.all(
      pages.map((p) => expect(p.locator("#ana-icerik [role=alert]").or(p.getByRole("heading", { name: /linkleri/ }))).toBeVisible()),
    );
    const rows = await sql`select role from "user"`;
    expect(rows).toHaveLength(1);
    expect(rows[0].role).toBe("admin");
    expect(pages.filter((p) => p.url().includes("/admin/davetler"))).toHaveLength(1);
    await Promise.all(pages.map((p) => p.context().close()));
  });

  test("normal kayıt davetsiz hâlâ reddedilir (0 kullanıcıda da)", async ({ request }) => {
    const r = await signUp(request, NEW);
    expect(r.status).toBe(403);
    expect(r.json.code).toBe("INVITE_REQUIRED");
    const bad = await signUp(request, { ...NEW, inviteCode: SETUP_TOKEN });
    expect(bad.status).toBe(403);
    expect(await userCount()).toBe(0);
  });
});
