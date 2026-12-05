import { MAX_USERS } from "../lib/constants";
import { expect, test } from "@playwright/test";
import { InviteError, createInvite } from "../lib/invites";
import { ADMIN, PASSWORD, adminId, insertInvite, insertUser, login, resetDb, signUp, sql, userCount } from "./helpers";

test.beforeEach(async () => {
  await resetDb();
});

const body = (extra: Record<string, unknown> = {}, n = 1) => ({ name: `Kisi ${n}`, email: `kisi${n}@test.local`, password: PASSWORD, ...extra });

test.describe("davetle kayıt (sunucu tarafı)", () => {
  test("davetsiz kayıt reddedilir", async ({ request }) => {
    const none = await signUp(request, body());
    expect(none.status).toBe(403);
    expect(none.json.code).toBe("INVITE_REQUIRED");

    const bad = await signUp(request, body({ inviteCode: "uydurma-kod" }));
    expect(bad.status).toBe(403);
    expect(bad.json.code).toBe("INVITE_NOT_FOUND");

    const empty = await signUp(request, body({ inviteCode: "" }));
    expect(empty.status).toBe(403);
    expect(await userCount()).toBe(1); // yalnız admin
  });

  test("geçerli davetle kayıt olur ve davet kullanıldı olarak işaretlenir", async ({ request }) => {
    const code = await insertInvite();
    const r = await signUp(request, body({ inviteCode: code }));
    expect(r.status).toBe(200);
    const [u] = await sql`select id, role from "user" where email = 'kisi1@test.local'`;
    expect(u.role).toBe("member");
    const [inv] = await sql`select used_at, used_by from invites where code = ${code}`;
    expect(inv.used_at).not.toBeNull();
    expect(inv.used_by).toBe(u.id);
  });

  test("rol alanı istemciden belirlenemez", async ({ request }) => {
    const code = await insertInvite();
    const r = await signUp(request, body({ inviteCode: code, role: "admin" }));
    expect(r.status).toBeLessThan(500);
    const rows = await sql`select role from "user" where email = 'kisi1@test.local'`;
    if (rows.length) expect(rows[0].role).toBe("member");
  });

  test("aynı davet ikinci kez kullanılamaz", async ({ request }) => {
    const code = await insertInvite();
    expect((await signUp(request, body({ inviteCode: code }, 1))).status).toBe(200);
    const second = await signUp(request, body({ inviteCode: code }, 2));
    expect(second.status).toBe(403);
    expect(second.json.code).toBe("INVITE_USED");
    expect(await userCount()).toBe(2);
  });

  test("aynı davetle eşzamanlı iki kayıttan yalnız biri başarılı olur", async ({ request }) => {
    const code = await insertInvite();
    const [a, b] = await Promise.all([signUp(request, body({ inviteCode: code }, 1)), signUp(request, body({ inviteCode: code }, 2))]);
    expect([a.status, b.status].sort()).toEqual([200, 403]);
    expect(await userCount()).toBe(2);
  });

  test("süresi dolmuş ve iptal edilmiş davet reddedilir", async ({ request }) => {
    const expired = await insertInvite({ expiresInMs: -60_000 });
    const e = await signUp(request, body({ inviteCode: expired }));
    expect(e.status).toBe(403);
    expect(e.json.code).toBe("INVITE_EXPIRED");

    const revoked = await insertInvite({ revoked: true });
    const r = await signUp(request, body({ inviteCode: revoked }, 2));
    expect(r.status).toBe(403);
    expect(r.json.code).toBe("INVITE_REVOKED");
    expect(await userCount()).toBe(1);
  });

  test("kayıt başarısız olursa (e-posta kayıtlı) davet hakkı geri verilir", async ({ request }) => {
    const code = await insertInvite();
    const dup = await signUp(request, { name: "X", email: ADMIN.email, password: PASSWORD, inviteCode: code });
    expect(dup.status).toBeGreaterThanOrEqual(400);
    const [inv] = await sql`select used_at from invites where code = ${code}`;
    expect(inv.used_at).toBeNull();
    expect((await signUp(request, body({ inviteCode: code }))).status).toBe(200);
  });

  test("davet sayfası geçersiz kod için kayıt formu göstermez", async ({ page }) => {
    await page.goto("/davet/gecersiz-kod");
    await expect(page.getByRole("heading", { name: "Davet geçersiz" })).toBeVisible();
    await expect(page.locator("form")).toHaveCount(0);
    const used = await insertInvite({ used: true });
    await page.goto(`/davet/${used}`);
    await expect(page.getByRole("heading", { name: "Davet kullanılmış" })).toBeVisible();
  });

  test("davet sayfasından arayüzle kayıt olunur ve başlangıç sihirbazına gidilir", async ({ page }) => {
    const code = await insertInvite();
    await page.goto(`/davet/${code}`);
    await page.locator("#name").fill("Ayşe Yılmaz");
    await page.locator("#email").fill("ayse@test.local");
    await page.locator("#password").fill(PASSWORD);
    await page.getByRole("button", { name: "Hesap oluştur" }).click();
    await expect(page.locator("#kvkk")).toBeVisible();
    await expect(page.locator("#ana-icerik [role=alert]")).toContainText("aydınlatma metnini");
    await page.locator("#kvkk").click();
    await page.getByRole("button", { name: "Hesap oluştur" }).click();
    await page.waitForURL("**/baslangic/kimlik");
    await expect(page.getByText("Adım 1/8")).toBeVisible();
  });
});

test.describe("giriş, çıkış ve korumalı rotalar", () => {
  test("giriş ve çıkış çalışır", async ({ page }) => {
    await login(page, ADMIN.email, ADMIN.password);
    await page.waitForURL("**/ilanlar");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("ilanlar");
    await page.getByRole("button", { name: "Çıkış yap" }).first().click();
    await page.waitForURL("**/giris");
    await page.goto("/ilanlar");
    await page.waitForURL("**/giris?sonra=%2Filanlar");
  });

  test("yanlış şifre satır içi hata gösterir", async ({ page }) => {
    await login(page, ADMIN.email, "yanlis-sifre-123");
    await expect(page.locator("#ana-icerik [role=alert]")).toContainText("E-posta veya şifre hatalı");
    await expect(page).toHaveURL(/\/giris/);
  });

  test("oturum çerezi 30 gün geçerli", async ({ page, context }) => {
    await login(page, ADMIN.email, ADMIN.password);
    await page.waitForURL("**/ilanlar");
    const c = (await context.cookies()).find((x) => x.name.endsWith("session_token"))!;
    const days = (c.expires - Date.now() / 1000) / 86400;
    expect(days).toBeGreaterThan(29);
    expect(days).toBeLessThanOrEqual(30.1);
  });

  test("korunan rotalar girişsiz /giris'e yönlendirilir", async ({ request }) => {
    for (const p of ["/ilanlar", "/firmalar", "/dogrulama", "/temas", "/takip", "/profil/arama", "/baslangic/kimlik", "/admin/davetler", "/ilanlar/1/paket"]) {
      const res = await request.get(p, { maxRedirects: 0 });
      expect(res.status(), p).toBe(307);
      expect(res.headers().location, p).toContain("/giris?sonra=");
    }
    for (const p of ["/", "/giris", "/kvkk", "/hata"]) {
      expect((await request.get(p, { maxRedirects: 0 })).status(), p).toBe(200);
    }
  });

  test("member kullanıcı /admin'e giremez, admin girer", async ({ page }) => {
    await insertUser("uye@test.local", "Üye Kişi", "member");
    await login(page, "uye@test.local", PASSWORD);
    await page.waitForURL("**/ilanlar");
    for (const p of ["/admin", "/admin/davetler", "/admin/kullanicilar"]) {
      await page.goto(p);
      await page.waitForURL("**/ilanlar");
      await expect(page.getByRole("link", { name: "Admin" })).toHaveCount(0);
    }
    await page.getByRole("button", { name: "Çıkış yap" }).first().click();
    await page.waitForURL("**/giris");

    await login(page, ADMIN.email, ADMIN.password);
    await page.waitForURL("**/ilanlar");
    await page.goto("/admin/davetler");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("linkleri");
  });
});

test("kullanıcı sınırı veritabanında da zorlanır (tetikleyici)", async () => {
  for (let i = 2; i <= MAX_USERS; i++) await insertUser(`d${i}@test.local`, `Kullanıcı ${i}`, "member");
  expect(await userCount()).toBe(MAX_USERS);
  await expect(insertUser("fazla@test.local", "Fazla", "member")).rejects.toThrow(/user_limit_reached/);
  // eşzamanlı ekleme: önce biri silinip sınırın bir altına inilir, ardından iki ekleme yarışır
  await sql`delete from "user" where email = ${`d${MAX_USERS}@test.local`}`;
  const r = await Promise.allSettled([insertUser("e1@test.local", "E1", "member"), insertUser("e2@test.local", "E2", "member")]);
  expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  expect(await userCount()).toBe(MAX_USERS);
});

test.describe("admin davetler ve kullanıcı sınırı", () => {
  test("admin arayüzden davet üretir, link ile kayıt olunur, iptal edilen davet çalışmaz", async ({ page, browser }) => {
    await login(page, ADMIN.email, ADMIN.password);
    await page.waitForURL("**/ilanlar");
    await page.goto("/admin/davetler");
    await expect(page.getByTestId("kullanici-sayaci")).toContainText(`1/${MAX_USERS}`);
    await page.locator("#note").fill("Ayşe için");
    await page.getByRole("button", { name: "Davet linki üret" }).click();
    const link = await page.locator("#yeni-link").inputValue();
    expect(link).toMatch(/\/davet\/[\w-]{20,}$/);
    await expect(page.getByRole("cell", { name: /^Ayşe için/ })).toBeVisible();

    // İptal et
    await page.locator("#note").fill("İptal edilecek");
    await page.getByRole("button", { name: "Davet linki üret" }).click();
    await expect(page.getByRole("cell", { name: /^İptal edilecek/ })).toBeVisible();
    const row = page.getByRole("row", { name: /İptal edilecek/ });
    const revokedLink = await page.locator("#yeni-link").inputValue();
    await row.getByRole("button", { name: /İptal et/ }).click();
    await page.getByRole("button", { name: "Daveti iptal et" }).click();
    await expect(page.getByRole("row", { name: /İptal edilecek/ }).getByText("İptal", { exact: true })).toBeVisible();

    const ctx = await browser.newContext({ baseURL: `http://localhost:${process.env.E2E_PORT ?? 3100}` });
    const p2 = await ctx.newPage();
    await p2.goto(new URL(revokedLink).pathname);
    await expect(p2.getByRole("heading", { name: "Davet iptal edilmiş" })).toBeVisible();
    await p2.goto(new URL(link).pathname);
    await expect(p2.getByRole("heading", { name: "Hesap oluştur" })).toBeVisible();
    await ctx.close();
  });

  test("sınır dolunca davet üretilemez (arayüz, sunucu ve kayıt)", async ({ page, request }) => {
    const pending = await insertInvite(); // henüz kullanılmamış davet
    for (let i = 2; i <= MAX_USERS - 1; i++) await insertUser(`u${i}@test.local`, `Kullanıcı ${i}`, "member");
    expect(await userCount()).toBe(MAX_USERS - 1);

    // sınırın bir altında davet üretilebilir
    await login(page, ADMIN.email, ADMIN.password);
    await page.waitForURL("**/ilanlar");
    await page.goto("/admin/davetler");
    await expect(page.getByTestId("kullanici-sayaci")).toContainText(`${MAX_USERS - 1}/${MAX_USERS}`);
    await page.getByRole("button", { name: "Davet linki üret" }).click();
    await expect(page.locator("#yeni-link")).toBeVisible();

    // son kullanıcı kayıt olur
    expect((await signUp(request, body({ inviteCode: pending }, MAX_USERS))).status).toBe(200);
    expect(await userCount()).toBe(MAX_USERS);

    // sınır doldu: arayüz üretimi kapatır
    await page.reload();
    await expect(page.getByTestId("kullanici-sayaci")).toContainText(`${MAX_USERS}/${MAX_USERS}`);
    await expect(page.getByRole("button", { name: "Davet linki üret" })).toHaveCount(0);
    await expect(page.getByText(`${MAX_USERS} kullanıcı sınırına ulaşıldı`)).toBeVisible();

    // Daha önce üretilmiş davetle fazladan kayıt sunucuda reddedilir
    const stale = await insertInvite();
    const r = await signUp(request, body({ inviteCode: stale }, MAX_USERS + 1));
    expect(r.status).toBe(403);
    expect(r.json.code).toBe("USER_LIMIT");
    expect(await userCount()).toBe(MAX_USERS);
    const [inv] = await sql`select used_at from invites where code = ${stale}`;
    expect(inv.used_at).toBeNull(); // davet tüketilmedi

    // Sunucu mantığı doğrudan da üretimi reddeder
        await expect(createInvite({ createdBy: await adminId() })).rejects.toBeInstanceOf(InviteError);
  });
});
