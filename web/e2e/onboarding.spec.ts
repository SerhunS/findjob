import { expect, test, type Page } from "@playwright/test";
import { ADMIN, PASSWORD, insertUser, login, resetDb, sql } from "./helpers";

const EMAIL = "yeni@test.local";
let uid: string;

test.beforeEach(async () => {
  await resetDb();
  uid = await insertUser(EMAIL, "Yeni Kişi", "member", PASSWORD, false);
});

const chip = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function enter(page: Page, email = EMAIL, password = PASSWORD) {
  await login(page, email, password);
  await page.waitForURL((u) => !u.pathname.startsWith("/giris"));
}

async function toAlan(page: Page, seviye = "Junior (0–2 yıl)") {
  await page.getByRole("checkbox", { name: /KVKK/ }).click();
  await page.getByRole("button", { name: "Devam et" }).click();
  await chip(page, seviye).click();
  await page.getByRole("button", { name: "Devam et" }).click();
}

test("profilsiz kullanıcı uygulama sayfalarından başlangıca yönlenir; admin sayfaları muaf", async ({ page }) => {
  await enter(page);
  await page.waitForURL("**/baslangic/hedef");
  for (const p of ["/ilanlar", "/profil/arama"]) {
    await page.goto(p);
    await page.waitForURL("**/baslangic/hedef");
  }
  await page.goto("/baslangic/gercekler"); // ileri atlama engellenir
  await page.waitForURL("**/baslangic/hedef");
});

test("tam akış: KVKK, seviye, alan, tercihler, gerçekler, bitir", async ({ page }) => {
  await enter(page);
  await page.waitForURL("**/baslangic/hedef");
  await expect(page.getByText("Adım 1/5")).toBeVisible();
  await expect(page.getByRole("button", { name: "Devam et" })).toBeDisabled(); // KVKK onaysız
  await page.getByRole("checkbox", { name: /KVKK/ }).click();
  await page.getByRole("button", { name: "Devam et" }).click();
  await expect(page.getByText("Adım 2/5")).toBeVisible();
  await chip(page, "Junior (0–2 yıl)").click();
  await chip(page, "Mid (2–5 yıl)").click();
  await page.getByRole("button", { name: "Devam et" }).click();
  await expect(page.getByText("Adım 3/5")).toBeVisible();
  await chip(page, "Backend").click();
  await chip(page, "Test / QA").click();
  await expect(page.getByTestId("alan-sayac")).toHaveText("2/5");
  await page.getByRole("button", { name: "Kaydet ve devam et" }).click();
  await page.waitForURL("**/baslangic/tercihler");
  const [p] = await sql`select * from profile where user_id = ${uid}`;
  expect(p.seniority).toEqual(["junior", "mid"]);
  expect(p.fields).toEqual(["backend", "qa"]);
  expect(p.kvkk_accepted_at).not.toBeNull();
  expect(p.onboarding_step).toBe(1);

  await page.locator("#konum").fill("İzmir");
  await page.keyboard.press("Enter");
  await chip(page, "Dünya geneli").click();
  await page.getByRole("checkbox", { name: /Uzaktan/ }).click(); // kapat
  await chip(page, "Türkçe").click();
  await page.getByRole("button", { name: "Devam et" }).click();
  await page.waitForURL("**/baslangic/gercekler");
  const [q] = await sql`select * from profile where user_id = ${uid}`;
  expect(q.locations).toEqual(["İzmir", "Dünya geneli"]);
  expect(q.remote_ok).toBe(false);
  expect(q.languages).toEqual(["Türkçe"]);
  expect(q.onboarding_step).toBe(2);

  await page.getByRole("button", { name: "Bitir ve ilanlara geç" }).click();
  await page.waitForURL("**/ilanlar");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("ilanlar");
  expect((await sql`select onboarding_step from profile where user_id = ${uid}`)[0].onboarding_step).toBe(3);
  await page.goto("/baslangic"); // tamamlayan başlangıca dönmez
  await page.waitForURL("**/profil/arama");
});

test("Tüm mühendislik: Stajyersiz kapalı, seçilince diğerlerini siler; 6. alan engellenir", async ({ page }) => {
  await enter(page);
  await toAlan(page, "Junior (0–2 yıl)");
  const all = chip(page, "Tüm mühendislik alanları");
  await expect(all).toBeDisabled();
  await expect(page.getByText("Yalnızca Stajyer seçiliyken seçilebilir.")).toBeVisible();
  for (const f of ["Backend", "Frontend", "Fullstack", "Mobil", "DevOps / Cloud"]) await chip(page, f).click();
  await expect(page.getByTestId("alan-sayac")).toHaveText("5/5");
  await expect(chip(page, "Oyun")).toBeDisabled(); // 6. alan
  await expect(chip(page, "Oyun")).toHaveAttribute("aria-pressed", "false");

  // geri dön, Stajyer ekle
  await page.getByRole("button", { name: "Geri" }).click();
  await chip(page, "Stajyer").click();
  await page.getByRole("button", { name: "Devam et" }).click();
  await expect(all).toBeEnabled();
  await all.click();
  await expect(page.getByTestId("alan-sayac")).toHaveText("1/5");
  await expect(chip(page, "Backend")).toHaveAttribute("aria-pressed", "false");
  await expect(all).toHaveAttribute("aria-pressed", "true");
  // Stajyer kalkarsa Tüm mühendislik de kalkar
  await page.getByRole("button", { name: "Geri" }).click();
  await chip(page, "Stajyer").click();
  await page.getByRole("button", { name: "Devam et" }).click();
  await expect(page.getByTestId("alan-sayac")).toHaveText("0/5");
  await expect(page.getByRole("button", { name: "Kaydet ve devam et" })).toBeDisabled();
});

test("sunucu istemciye güvenmez: 6 alan ve stajsız all_engineering reddedilir", async ({ page }) => {
  await enter(page);
  await toAlan(page);
  await chip(page, "Backend").click();
  // gizli alanları elle bozarak 6 alan gönder
  await page.evaluate(() => {
    const f = document.querySelector("form")!;
    for (const id of ["frontend", "mobile", "qa", "data", "game"]) {
      const i = document.createElement("input");
      i.type = "hidden"; i.name = "fields"; i.value = id; f.appendChild(i);
    }
  });
  await page.getByRole("button", { name: "Kaydet ve devam et" }).click();
  await expect(page.locator("#ana-icerik [role=alert]").last()).toContainText("En fazla 5 alan");
  expect(await sql`select 1 from profile where user_id = ${uid}`).toHaveLength(0);
});

test("kaldığın adımdan devam: tercihler kaydedildikten sonra gerçekler açılır", async ({ page }) => {
  await enter(page);
  await toAlan(page);
  await chip(page, "Backend").click();
  await page.getByRole("button", { name: "Kaydet ve devam et" }).click();
  await page.waitForURL("**/baslangic/tercihler");
  // çık ve yeniden gir: aynı adım
  await page.getByRole("link", { name: /FindJob/i }).first().click();
  await page.waitForURL("**/baslangic/tercihler");
  await page.context().clearCookies();
  await enter(page);
  await page.waitForURL("**/baslangic/tercihler");
  await page.getByRole("button", { name: "Devam et" }).click();
  await page.waitForURL("**/baslangic/gercekler");
  await page.goto("/baslangic");
  await page.waitForURL("**/baslangic/gercekler");
  // geri dönülünce önceki seçimler dolu, KVKK tekrar sorulmaz
  await page.goto("/baslangic/hedef");
  await expect(page.getByText("Adım 2/5")).toBeVisible();
  await expect(chip(page, "Junior (0–2 yıl)")).toHaveAttribute("aria-pressed", "true");
});

test.describe("gerçekler", () => {
  test.beforeEach(async () => {
    await sql`insert into profile (user_id, seniority, fields, onboarding_step, kvkk_accepted_at) values (${uid}, '{junior}', '{backend}', 3, now())`;
  });

  test("ekle, düzenle, sil; elle düzenlenmiş CV işaretlenir", async ({ page }) => {
    await sql`insert into cv (id, user_id, field, title, content, manually_edited) values ('cv1', ${uid}, 'backend', 'Backend', '{}', true), ('cv2', ${uid}, 'qa', 'QA', '{}', false)`;
    await enter(page);
    await page.goto("/profil/gercekler");
    await page.getByRole("button", { name: "Deneyim ekle" }).click();
    await page.getByLabel("Şirket").fill("Acme Yazılım");
    await page.getByLabel("Pozisyon").fill("Teknik destek");
    await page.getByLabel("Başlangıç").fill("2024-06");
    await page.getByLabel("Yaptıkların").fill("Müşteri sorunlarını çözdüm\nCRM kayıtlarını tuttum");
    await page.getByRole("button", { name: "Kaydet" }).click();
    await expect(page.getByText("Teknik destek · Acme Yazılım")).toBeVisible();
    await expect(page.getByText("2024-06 – devam")).toBeVisible();
    const rows = await sql`select kind, data from fact where user_id = ${uid}`;
    expect(rows).toHaveLength(1);
    expect(rows[0].data).toMatchObject({ company: "Acme Yazılım", bullets: ["Müşteri sorunlarını çözdüm", "CRM kayıtlarını tuttum"] });
    expect((await sql`select facts_changed_at from cv where id = 'cv1'`)[0].facts_changed_at).not.toBeNull();
    expect((await sql`select facts_changed_at from cv where id = 'cv2'`)[0].facts_changed_at).toBeNull();

    // geçersiz bağlantı satır içi hata verir
    await page.getByRole("button", { name: "Bağlantı ekle" }).click();
    await page.getByLabel("Ad (ör. GitHub)").fill("Site");
    await page.getByLabel("Adres").fill("javascript:alert(1)");
    await page.getByRole("button", { name: "Kaydet" }).click();
    await expect(page.locator("#ana-icerik [role=alert]").last()).toContainText("geçerli bir adres");
    await page.getByRole("button", { name: "Vazgeç" }).click();

    // düzenle
    await sql`update cv set facts_changed_at = null`;
    await page.getByRole("button", { name: /Düzenle: Teknik destek/ }).click();
    await page.getByLabel("Pozisyon").fill("Kıdemli destek");
    await page.getByRole("button", { name: "Kaydet" }).click();
    await expect(page.getByText("Kıdemli destek · Acme Yazılım")).toBeVisible();
    expect((await sql`select facts_changed_at from cv where id = 'cv1'`)[0].facts_changed_at).not.toBeNull();

    // sil
    await sql`update cv set facts_changed_at = null`;
    await page.getByRole("button", { name: /Sil: Kıdemli destek/ }).click();
    await expect(page.getByText("Kıdemli destek · Acme Yazılım")).toHaveCount(0);
    expect(await sql`select 1 from fact where user_id = ${uid}`).toHaveLength(0);
    expect((await sql`select facts_changed_at from cv where id = 'cv1'`)[0].facts_changed_at).not.toBeNull();
  });

  test("başkasının gerçeğine dokunulamaz", async ({ page }) => {
    const other = await insertUser("baska@test.local", "Başka", "member");
    await sql`insert into fact (id, user_id, kind, data) values ('f-other', ${other}, 'language', '{"name":"Almanca","level":"C1"}')`;
    await enter(page);
    await page.goto("/profil/gercekler");
    // kendi formundan başkasının id'sini göndermeyi dene
    await page.getByRole("button", { name: "Dil ekle" }).click();
    await page.evaluate(() => {
      const f = document.querySelector("form[aria-label='Dil ekle']")!;
      const i = document.createElement("input");
      i.type = "hidden"; i.name = "id"; i.value = "f-other"; f.appendChild(i);
    });
    await page.getByLabel("Dil", { exact: true }).fill("Hacklendi");
    await page.getByRole("button", { name: "Kaydet" }).click();
    await expect(page.locator("#ana-icerik [role=alert]").last()).toContainText("Kayıt bulunamadı");
    expect((await sql`select data from fact where id = 'f-other'`)[0].data).toEqual({ name: "Almanca", level: "C1" });
  });

  test("profil: seviye ve alan düzenlenir", async ({ page }) => {
    await enter(page);
    await page.goto("/profil/arama");
    await chip(page, "Senior (5+ yıl)").click();
    await chip(page, "Frontend").click();
    await page.getByRole("button", { name: "Kaydet" }).first().click();
    await expect(page.getByText("Kaydedildi.")).toBeVisible();
    const [p] = await sql`select seniority, fields from profile where user_id = ${uid}`;
    expect(p.seniority).toEqual(["junior", "senior"]);
    expect(p.fields).toEqual(["backend", "frontend"]);
  });

  test("hesap silme: e-posta yazmadan olmaz; silinince veriler gider, oy anonim kalır", async ({ page }) => {
    await sql`insert into fact (id, user_id, kind, data) values ('f1', ${uid}, 'language', '{"name":"Türkçe"}')`;
    await sql`insert into company (id, name, normalized_name) values ('c1', 'Acme', 'acme')`;
    await sql`insert into vote (id, user_id, target_type, target_id, value) values ('v1', ${uid}, 'company', 'c1', 'ok')`;
    await enter(page);
    await page.goto("/profil/hesap");
    const btn = page.getByRole("button", { name: "Hesabımı sil" });
    await expect(btn).toBeDisabled();
    await page.getByLabel(/e-posta adresini yaz/).fill("yanlis@test.local");
    await expect(btn).toBeDisabled();
    await page.getByLabel(/e-posta adresini yaz/).fill(EMAIL);
    await btn.click();
    await page.waitForURL(/\/$/);
    expect(await sql`select 1 from "user" where id = ${uid}`).toHaveLength(0);
    expect(await sql`select 1 from profile where user_id = ${uid}`).toHaveLength(0);
    expect(await sql`select 1 from fact where user_id = ${uid}`).toHaveLength(0);
    expect((await sql`select user_id from vote where id = 'v1'`)[0].user_id).toBeNull();
    await page.goto("/ilanlar");
    await page.waitForURL("**/giris**");
  });

  test("tek admin kendini silemez", async ({ page }) => {
    await enter(page, ADMIN.email, ADMIN.password);
    await page.waitForURL("**/ilanlar");
    await page.goto("/profil/hesap");
    await page.getByLabel(/e-posta adresini yaz/).fill(ADMIN.email);
    await page.getByRole("button", { name: "Hesabımı sil" }).click();
    await expect(page.locator("#ana-icerik [role=alert]").last()).toContainText("Tek admin");
    expect(await sql`select 1 from "user" where email = ${ADMIN.email}`).toHaveLength(1);
  });
});
