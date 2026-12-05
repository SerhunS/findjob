// G4 ekran görüntüleri (açık/koyu): çalışan sunucu (SHOTS_URL) + test veritabanı gerekir.
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { PASSWORD, insertUser, resetDb, sql } from "../e2e/helpers";
import { seedDemo } from "../e2e/seed";

const URL_BASE = process.env.SHOTS_URL ?? "http://localhost:3100";
const OUT = process.env.SCREENS_DIR ?? "../docs/screens/g4";

async function main() {
  await resetDb();
  await seedDemo(sql);
  const id = await insertUser("ayse@ornek.com", "Ayşe Yılmaz", "member", PASSWORD, false);
  await sql`insert into profile (user_id, seniority, fields, onboarding_step, kvkk_accepted_at) values (${id}, ${["intern", "junior", "mid"]}::text[], ${["backend", "frontend", "mobile"]}::text[], 3, now())`;
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome" });
  for (const [scheme, w] of [["light", 1440], ["dark", 1440], ["light", 390], ["dark", 390]] as const) {
    const mobile = w < 800;
    const sfx = mobile ? `${scheme}-390` : scheme;
    const ctx = await browser.newContext({ baseURL: URL_BASE, colorScheme: scheme, viewport: { width: w, height: mobile ? 844 : 900 }, isMobile: mobile, hasTouch: mobile, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
    const page = await ctx.newPage();
    for (const [name, path] of [["ana-sayfa", "/"], ["giris", "/giris"]] as const) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(350);
      await page.screenshot({ path: `${OUT}/${name}-${sfx}.png`, fullPage: !mobile });
    }
    await page.goto("/giris");
    await page.locator("#email").fill("ayse@ornek.com");
    await page.locator("#password").fill(PASSWORD);
    await page.getByRole("button", { name: "Giriş yap" }).click();
    await page.waitForURL("**/ilanlar");
    for (const [name, path] of [["ilanlar", "/ilanlar"], ["firmalar", "/firmalar"], ["ilan-detay", "/ilanlar/job-01"], ["profil-hesap", "/profil/hesap"]] as const) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(350);
      await page.screenshot({ path: `${OUT}/${name}-${sfx}.png`, fullPage: !mobile });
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
