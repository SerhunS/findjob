// Ekran görüntüleri: açık/karanlık × 390/1440 px. Çalışan bir sunucu (SHOTS_URL) ve test veritabanı gerekir.
//   TEST_DATABASE_URL=... SHOTS_URL=http://localhost:3100 npm run screens
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { randomBytes, randomUUID } from "node:crypto";
import { ADMIN, adminId, insertUser, resetDb, sql } from "../e2e/helpers";

const URL_BASE = process.env.SHOTS_URL ?? "http://localhost:3100";
const OUT = process.env.SCREENS_DIR ?? "/home/claude/projects/findjob-vercel/screens/f0-3";
const CHROME = process.env.CHROME_PATH ?? "/usr/bin/google-chrome";

async function invite(note: string | null, opts: { daysLeft?: number; used?: string; revoked?: boolean } = {}) {
  const exp = new Date(Date.now() + (opts.daysLeft ?? 7) * 86_400_000).toISOString();
  const created = new Date(Date.now() - 86_400_000).toISOString();
  const now = new Date().toISOString();
  await sql`insert into invites (id, code, note, created_by, created_at, expires_at, used_at, used_by, revoked_at)
    values (${randomUUID()}, ${randomBytes(18).toString("base64url")}, ${note}, ${await adminId()}, ${created}::timestamptz, ${exp}::timestamptz,
            ${opts.used ? now : null}::timestamptz, ${opts.used ?? null}, ${opts.revoked ? now : null}::timestamptz)`;
}

async function main() {
  await resetDb();
  const u1 = await insertUser("ayse@ornek.com", "Ayşe Yılmaz", "member");
  await insertUser("mert@ornek.com", "Mert Çelik", "member");
  await invite("Ayşe için", { used: u1 });
  await invite("Gökçe — şubat", { daysLeft: 6 });
  await invite("Süresi dolan deneme", { daysLeft: -2 });
  await invite("İptal edilen", { revoked: true });
  await invite(null, { daysLeft: 3 });

  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: CHROME });
  const sizes = [
    { name: "390", width: 390, height: 844, dpr: 2 },
    { name: "1440", width: 1440, height: 900, dpr: 1 },
  ];
  for (const scheme of ["light", "dark"] as const) {
    for (const s of sizes) {
      const ctx = await browser.newContext({
        baseURL: URL_BASE,
        colorScheme: scheme,
        viewport: { width: s.width, height: s.height },
        deviceScaleFactor: s.dpr,
        isMobile: s.width < 600,
        hasTouch: s.width < 600,
        locale: "tr-TR",
        timezoneId: "Europe/Istanbul",
      });
      const page = await ctx.newPage();
      const shot = async (name: string) => {
        await page.waitForLoadState("networkidle");
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(350); // tema geçişi bitsin
        await page.screenshot({ path: `${OUT}/${name}-${scheme}-${s.name}.png`, fullPage: true });
      };
      await page.goto("/");
      await shot("landing");
      await page.goto("/giris");
      await shot("giris");
      await page.locator("#email").fill(ADMIN.email);
      await page.locator("#password").fill(ADMIN.password);
      await page.getByRole("button", { name: "Giriş yap" }).click();
      await page.waitForURL("**/ilanlar");
      await shot("ilanlar-bos");
      await page.goto("/admin/davetler");
      await shot("admin-davetler");
      await ctx.close();
    }
  }
  await browser.close();
  await sql.end();
  console.log("Ekran görüntüleri:", OUT);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
