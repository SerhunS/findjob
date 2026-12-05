// F1-10 ekran görüntüleri (açık/koyu): çalışan sunucu (SHOTS_URL) + test veritabanı gerekir.
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { PASSWORD, insertUser, resetDb, sql } from "../e2e/helpers";

const URL_BASE = process.env.SHOTS_URL ?? "http://localhost:3100";
const OUT = process.env.SCREENS_DIR ?? "../docs/screens/f1-10";

async function main() {
  await resetDb();
  await insertUser("ayse@ornek.com", "Ayşe Yılmaz", "member");
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome" });
  for (const scheme of ["light", "dark"] as const) {
    const ctx = await browser.newContext({ baseURL: URL_BASE, colorScheme: scheme, viewport: { width: 1000, height: 700 }, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
    const page = await ctx.newPage();
    await page.goto("/giris");
    await page.locator("#email").fill("ayse@ornek.com");
    await page.locator("#password").fill(PASSWORD);
    await page.getByRole("button", { name: "Giriş yap" }).click();
    await page.waitForURL("**/ilanlar");
    await page.goto("/profil/arama");
    const box = page.getByRole("combobox", { name: "Konumlar" });
    await box.evaluate((el) => el.scrollIntoView({ block: "start" }));
    await box.fill("mani");
    await box.press("ArrowDown");
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${OUT}/oneri-${scheme}.png` });
    await ctx.close();
  }
  await browser.close();
  await sql.end();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
