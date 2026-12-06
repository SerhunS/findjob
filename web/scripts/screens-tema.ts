// G4 açık/koyu tema ekran görüntüleri → docs/screens/. Çalışan sunucu (SHOTS_URL) + test veritabanı gerekir.
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { PASSWORD, insertUser, resetDb, sql } from "../e2e/helpers";
import { seedDemo } from "../e2e/seed";

const URL_BASE = process.env.SHOTS_URL ?? "http://localhost:3100";
const OUT = process.env.SCREENS_DIR ?? "../docs/screens";

async function main() {
  await resetDb();
  await seedDemo(sql);
  await insertUser("admin@ornek.com", "Yönetici", "admin", PASSWORD);
  const [j] = await sql`select id from job where company_id is not null order by first_seen_at desc limit 1`;
  const [c] = await sql`select id from company order by name limit 1`;
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome" });
  for (const theme of ["dark", "light"] as const) {
    const ctx = await browser.newContext({ baseURL: URL_BASE, viewport: { width: 1280, height: 900 }, locale: "tr-TR", timezoneId: "Europe/Istanbul" });
    await ctx.addInitScript((t) => localStorage.setItem("findjob-tema", t), theme);
    const page = await ctx.newPage();
    await page.goto("/");
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/tema-ana-sayfa-${theme}.png`, fullPage: true });
    await page.goto("/giris");
    await page.locator("#email").fill("admin@ornek.com");
    await page.locator("#password").fill(PASSWORD);
    await page.getByRole("button", { name: "Giriş yap" }).click();
    await page.waitForURL("**/ilanlar");
    for (const [name, path] of [["ilanlar", "/ilanlar"], ["ilan-detay", `/ilanlar/${j.id}`], ["firmalar", "/firmalar"], ["firma-detay", `/firmalar/${c.id}`], ["profil", "/profil"], ["admin", "/admin/davetler"]] as const) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${OUT}/tema-${name}-${theme}.png`, fullPage: true });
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
