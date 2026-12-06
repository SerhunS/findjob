// Seviyesi belirsiz ilanlara yapay zekâ ile seviye verir (S5). Varsayılan deneme: yazmaz; --apply yazar.
// Kullanım: DATABASE_URL=postgres://... AI_BASE_URL=... AI_API_KEY=... AI_MODEL=... npm run seniority:ai -- [--limit=N] [--apply]
// Üretim veritabanına yazabileceği için DATABASE_URL açıkça verilmeli (.env dosyaları YÜKLENMEZ). Günlük sınır AI_SENIORITY_DAILY (varsayılan 300).
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { aiAvailable } from "../lib/ai";
import { runSeniorityAI } from "../lib/seniority-ai";

const log = (m: string) => console.log(`[${new Date().toISOString()}] ${m}`);
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL açıkça verilmeli (örn. DATABASE_URL=postgres://... npm run seniority:ai).");
  process.exit(1);
}
if (!aiAvailable()) {
  log("AI_BASE_URL yok, adım atlandı");
  process.exit(0);
}
const limit = Number(process.argv.find((a) => a.startsWith("--limit="))?.split("=")[1] ?? Infinity);
const client = postgres(url, { max: 2, prepare: false, onnotice: () => {} });
// tsx CJS çıktısında üst düzey await yok.
runSeniorityAI(drizzle(client), { limit, apply: process.argv.includes("--apply"), log })
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => client.end());
