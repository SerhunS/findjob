import { expect, test } from "./fixtures";
import { insertUser, login, resetDb, sql } from "./helpers";

const EMAIL = "konum@test.local";
let uid: string;
test.beforeEach(async ({ page }) => {
  await resetDb();
  uid = await insertUser(EMAIL, "Konum Test", "member");
  await login(page, EMAIL, "uzun-sifre-12345");
  await page.waitForURL("**/ilanlar");
  await page.goto("/profil/arama");
});

const form = (page: import("@playwright/test").Page) => page.locator("form", { has: page.getByRole("combobox", { name: "Konumlar" }) });
const tags = (page: import("@playwright/test").Page) => page.getByRole("list", { name: "Konumlar seçimleri" });

test("mani yazınca öneri gelir; klavye ile seçilir, etiket eklenir, kaydedilince kalır", async ({ page }) => {
  const box = page.getByRole("combobox", { name: "Konumlar" });
  await box.fill("mani");
  await expect(box).toHaveAttribute("aria-expanded", "true");
  const first = page.getByRole("option", { name: "Manisa, Turkey" });
  await expect(first).toBeVisible();
  await expect(page.getByRole("listbox").getByRole("option").first()).toHaveText("Manisa, Turkey");
  await box.press("ArrowDown");
  await expect(box).toHaveAttribute("aria-activedescendant", (await first.getAttribute("id"))!);
  await box.press("Enter");
  await expect(tags(page).getByText("Manisa, Turkey")).toBeVisible();
  await expect(box).toHaveValue("");
  await expect(box).toHaveAttribute("aria-expanded", "false");
  await form(page).getByRole("button", { name: "Kaydet" }).click();
  await expect(form(page).getByText("Kaydedildi.")).toBeVisible();
  expect((await sql`select locations from profile where user_id = ${uid}`)[0].locations).toEqual(["Manisa, Turkey"]);
  await page.reload();
  await expect(tags(page).getByText("Manisa, Turkey")).toBeVisible();
});

test("fare ile seçim; Esc listeyi kapatır; yinelenen eklenmez", async ({ page }) => {
  const box = page.getByRole("combobox", { name: "Konumlar" });
  await box.fill("izm");
  await page.getByRole("option", { name: "İzmir, Turkey" }).click();
  await expect(tags(page).getByText("İzmir, Turkey")).toBeVisible();
  await box.fill("izmir");
  await expect(page.getByRole("option", { name: "İzmir, Turkey" })).toHaveCount(0); // zaten seçili
  await box.fill("İZMİR, TURKEY");
  await box.press("Enter");
  await expect(tags(page).getByText(/zmir, turkey/i)).toHaveCount(1);
  await box.fill("berl");
  await expect(page.getByRole("option", { name: "Berlin, Germany" })).toBeVisible();
  await box.press("Escape");
  await expect(box).toHaveAttribute("aria-expanded", "false");
});

test("serbest metin Enter ile olduğu gibi eklenir; Dünya geneli korunur", async ({ page }) => {
  const box = page.getByRole("combobox", { name: "Konumlar" });
  await box.fill("Mars Kolonisi");
  await box.press("Enter");
  await expect(tags(page).getByText("Mars Kolonisi")).toBeVisible();
  await page.getByRole("button", { name: "Dünya geneli" }).click();
  await form(page).getByRole("button", { name: "Kaydet" }).click();
  await expect(form(page).getByText("Kaydedildi.")).toBeVisible();
  expect((await sql`select locations from profile where user_id = ${uid}`)[0].locations).toEqual(["Mars Kolonisi", "Dünya geneli"]);
});
