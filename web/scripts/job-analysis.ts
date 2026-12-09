// İlan analizi doldurma: açık ilanlara kural analizi (hepsi), --ai ile ayrıca günlük sınır (AI_ANALYSIS_DAILY, vars. 300) içinde yapay zekâ.
// Kullanım: DATABASE_URL=postgres://... [AI_BASE_URL=... AI_API_KEY=... AI_MODEL=...] npm run analysis:backfill -- [--ai] [--limit=N] [--minutes=N]
// Üretim veritabanına yazar: DATABASE_URL açıkça verilmeli (.env dosyaları YÜKLENMEZ), doğrudan (havuzsuz) adres olmalı. Tekrar çalıştırılabilir (yalnız eksik/bayat ilanlar).
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { aiAvailable } from "../lib/ai";
import { runJobAnalysis } from "../lib/job-analysis-db";

const log = (m: string) => console.log(`[${new Date().toISOString()}] ${m}`);
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL açıkça verilmeli (örn. DATABASE_URL=postgres://... npm run analysis:backfill).");
  process.exit(1);
}
const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split("=")[1];
const ai = process.argv.includes("--ai");
if (ai && !aiAvailable()) log("AI_BASE_URL yok: yalnız kural analizi yapılacak");
const minutes = Number(arg("minutes") ?? 0);
const limit = Number(arg("limit") ?? Infinity);
const client = postgres(url, { max: 2, prepare: false, onnotice: () => {} });
// tsx CJS çıktısında üst düzey await yok.
runJobAnalysis(drizzle(client), { ai: ai && aiAvailable(), limit, until: minutes > 0 ? Date.now() + minutes * 60_000 : undefined, log })
  .then((r) => log(`bitti: ${JSON.stringify(r)}`))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => client.end());
