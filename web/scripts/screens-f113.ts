// F1-13 ekran görüntüleri: ana sayfa (girişsiz) + /ilanlar, 1440 ve 390 genişlik, açık/karanlık.
//   TEST_DATABASE_URL=... SHOTS_URL=http://localhost:3204 npx tsx scripts/screens-f113.ts
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { PASSWORD, insertUser, login, resetDb, sql } from "../e2e/helpers";
import { seedDemo } from "../e2e/seed";

const BASE = process.env.SHOTS_URL ?? "http://localhost:3204";
const OUT = process.env.SCREENS_DIR ?? "../docs/screens/f1-13";

async function main() {
  await resetDb();
  await seedDemo(sql);
  await insertUser("ayse@ornek.com", "Ayşe Yılmaz", "member");
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome" });
  for (const scheme of ["light", "dark"] as const) {
    for (const [w, h] of [[1440, 900], [390, 844]] as const) {
      const ctx = await browser.newContext({ baseURL: BASE, colorScheme: scheme, viewport: { width: w, height: h }, locale: "tr-TR" });
      const page = await ctx.newPage();
      const shot = async (name: string) => {
        await page.waitForLoadState("networkidle");
        await page.waitForTimeout(350);
        await page.screenshot({ path: `${OUT}/${name}-${w}-${scheme}.png`, fullPage: true });
      };
      await page.goto("/");
      await shot("ana-sayfa");
      await login(page, "ayse@ornek.com", PASSWORD);
      await page.waitForURL("**/ilanlar");
      await shot("ilanlar");
      await page.goto("/");
      await shot("ana-sayfa-giris");
      await ctx.close();
    }
  }
  await browser.close();
  await sql.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
