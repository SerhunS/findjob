import { existsSync } from "node:fs";
// .env.local ve .env dosyalarını (varsa) yükler; zaten tanımlı değişkenlerin üzerine yazmaz.
export function loadEnv() {
  for (const f of [".env.local", ".env"]) if (existsSync(f)) process.loadEnvFile(f);
}
