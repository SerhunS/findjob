// F1-5 ekran görüntüleri (açık/koyu): çalışan sunucu (SHOTS_URL) + test veritabanı gerekir.
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { PASSWORD, insertUser, resetDb, sql } from "../e2e/helpers";
import { seedDemo } from "../e2e/seed";

const URL_BASE = process.env.SHOTS_URL ?? "http://localhost:3100";
const OUT = process.env.SCREENS_DIR ?? "../docs/screens/f1-5";

async function main() {
  await resetDb();
  await seedDemo(sql);
  const id = await insertUser("ayse@ornek.com", "Ayşe Yılmaz", "member");
  await sql`insert into profile (user_id, seniority, fields) values (${id}, ${["intern", "junior", "mid"]}::text[], ${["backend", "frontend", "mobile"]}::text[])`;
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome" });
  for (const scheme of ["light", "dark"] as const) {
    const ctx = await browser.newContext({ baseURL: URL_BASE, colorScheme: scheme, viewport: { width: 1280, height: 900 }, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
    const page = await ctx.newPage();
    await page.goto("/giris");
    await page.locator("#email").fill("ayse@ornek.com");
    await page.locator("#password").fill(PASSWORD);
    await page.getByRole("button", { name: "Giriş yap" }).click();
    await page.waitForURL("**/ilanlar");
    for (const [name, path] of [["ilanlar", "/ilanlar"], ["ilan-detay", "/ilanlar/job-01"]] as const) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(350);
      await page.screenshot({ path: `${OUT}/${name}-${scheme}.png`, fullPage: true });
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
