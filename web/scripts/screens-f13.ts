// F1-3 ekran görüntüleri: başlangıç adımları, açık/karanlık. Çalışan sunucu (SHOTS_URL) ve test veritabanı gerekir.
//   TEST_DATABASE_URL=... SHOTS_URL=http://localhost:3113 npx tsx scripts/screens-f13.ts
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { PASSWORD, insertUser, login, resetDb, sql } from "../e2e/helpers";

const BASE = process.env.SHOTS_URL ?? "http://localhost:3113";
const OUT = process.env.SCREENS_DIR ?? "docs/screens/f1-3";

async function main() {
  await resetDb();
  const uid = await insertUser("ayse@ornek.com", "Ayşe Yılmaz", "member", PASSWORD, false);
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome" });
  for (const scheme of ["light", "dark"] as const) {
    await sql`delete from profile where user_id = ${uid}`;
    await sql`delete from fact where user_id = ${uid}`;
    const ctx = await browser.newContext({ baseURL: BASE, colorScheme: scheme, viewport: { width: 900, height: 800 }, locale: "tr-TR" });
    const page = await ctx.newPage();
    const shot = async (name: string) => {
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(350);
      await page.screenshot({ path: `${OUT}/${name}-${scheme}.png`, fullPage: true });
    };
    const chip = (n: string) => page.getByRole("button", { name: n, exact: true });
    await login(page, "ayse@ornek.com", PASSWORD);
    await page.waitForURL("**/baslangic/hedef");
    await shot("1-kvkk");
    await page.getByRole("checkbox", { name: /KVKK/ }).click();
    await page.getByRole("button", { name: "Devam et" }).click();
    await chip("Stajyer").click();
    await chip("Yeni mezun").click();
    await shot("2-seviye");
    await page.getByRole("button", { name: "Devam et" }).click();
    await chip("Backend").click();
    await chip("Test / QA").click();
    await chip("Siber güvenlik").click();
    await shot("3-alan");
    await page.getByRole("button", { name: "Kaydet ve devam et" }).click();
    await page.waitForURL("**/baslangic/tercihler");
    await page.locator("#konum").fill("İzmir");
    await page.keyboard.press("Enter");
    await chip("Türkçe").click();
    await shot("4-tercihler");
    await page.getByRole("button", { name: "Devam et" }).click();
    await page.waitForURL("**/baslangic/gercekler");
    for (const [kind, vals] of [
      ["Deneyim ekle", { company: "Acme Restoran Yazılım", title: "Teknik destek", start: "2024-06", bullets: "POS ve çevrimiçi sipariş sorunlarını çözdüm" }],
      ["Beceri ekle", { items: "Python, SQL, Linux, REST" }],
    ] as const) {
      await page.getByRole("button", { name: kind }).click();
      for (const [l, v] of Object.entries(vals)) await page.locator(`#fact-${l}`).fill(v);
      await page.getByRole("button", { name: "Kaydet" }).click();
      await page.waitForLoadState("networkidle");
    }
    await page.getByRole("button", { name: "Dil ekle" }).click();
    await shot("5-gercekler");
    await ctx.close();
  }
  await browser.close();
  await sql.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
