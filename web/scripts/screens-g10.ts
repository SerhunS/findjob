// G10 ekran görüntüleri (koyu panel görünümü): çalışan sunucu (SHOTS_URL) + test veritabanı gerekir.
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { PASSWORD, insertUser, resetDb, sql } from "../e2e/helpers";
import { seedDemo } from "../e2e/seed";

const URL_BASE = process.env.SHOTS_URL ?? "http://localhost:3100";
const OUT = process.env.SCREENS_DIR ?? "../docs/screens/g10";

async function main() {
  await resetDb();
  await seedDemo(sql);
  await insertUser("ayse@ornek.com", "Ayşe Yılmaz", "member", PASSWORD);
  const [c] = await sql`select id from company order by name limit 1`;
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome" });
  for (const w of [1440, 390]) {
    const mobile = w < 800;
    const ctx = await browser.newContext({ baseURL: URL_BASE, viewport: { width: w, height: mobile ? 844 : 900 }, isMobile: mobile, hasTouch: mobile, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
    const page = await ctx.newPage();
    await page.goto("/giris");
    await page.locator("#email").fill("ayse@ornek.com");
    await page.locator("#password").fill(PASSWORD);
    await page.getByRole("button", { name: "Giriş yap" }).click();
    await page.waitForURL("**/ilanlar");
    for (const [name, path] of [["ilanlar", "/ilanlar"], ["firma-detay", `/firmalar/${c.id}`], ["ilgilendiklerim", "/ilgilendiklerim"], ["profil", "/profil"]] as const) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(350);
      await page.screenshot({ path: `${OUT}/${name}-${w}.png`, fullPage: false });
    }
    await ctx.close();
  }
  await browser.close();
  await sql.end();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
