import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";

// Test veritabanı: yerel Postgres. Üretim/Neon verisine ASLA işaret etmemeli (her testten önce şema sıfırlanır).
export const TEST_DB = process.env.TEST_DATABASE_URL ?? "postgres://postgres@127.0.0.1:54329/findjob_test";
process.env.TEST_DATABASE_URL = TEST_DB;
// Test sürecinin içe aktardığı sunucu kodu (lib/invites) da yalnızca test veritabanına bağlanır.
process.env.DATABASE_URL = TEST_DB;
// Sunucu ve testler aynı değeri kullanır (en az 32 karakter).
process.env.SETUP_TOKEN = "test-kurulum-tokeni-0123456789-abcdef";
const PORT = Number(process.env.E2E_PORT ?? 3100);
const CHROME = process.env.CHROME_PATH ?? (existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  timeout: 60_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "tr-TR",
    timezoneId: "Europe/Istanbul",
    launchOptions: CHROME ? { executablePath: CHROME } : undefined,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } }],
  webServer: {
    // `npm run build` önceden çalışmış olmalı (test:e2e betiği bunu yapar).
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/kvkk`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      DATABASE_URL: TEST_DB,
      BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret-1234",
      BETTER_AUTH_URL: `http://localhost:${PORT}`,
      AUTH_RATE_LIMIT: "off",
      SETUP_TOKEN: process.env.SETUP_TOKEN,
      CRON_SECRET: "test-cron-secret-0123456789",
      VERIFY_FIXTURES: "1", // doğrulama ağ yerine lib/fixtures/verify okur (yalnızca testte)
      HEALTH_NO_CACHE: "1", // Sağlık sayfası önbelleği kapalı (her test veritabanını sıfırlar)
      COLLECT_FIXTURES: "1", // tarama kaynakları ağ yerine collect/fixtures okur (yalnızca testte)
      AI_BASE_URL: "http://ai.invalid/v1", // yapay zekâ "açık" görünür; AI_FIXTURES ağa çıkmadan sabit özet yazar (yalnızca testte)
      AI_FIXTURES: "1",
    },
  },
});
