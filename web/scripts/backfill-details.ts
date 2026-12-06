// kariyer.net ilan detaylarını tamamlar (açıklama + Pozisyon Seviyesi/Deneyim) ve seviyeyi/alanı yeniden hesaplar.
// Kullanım: DATABASE_URL=postgres://... npm run backfill:details -- [--minutes=N] [--limit=N]
// Üretim veritabanına yazabileceği için DATABASE_URL açıkça verilmeli (.env dosyaları YÜKLENMEZ). Devam ettirilebilir: çekilen ilan
// detail_fetched_at ile işaretlenir, tekrar çalıştırınca kalan yerden sürer. Seviyesi belirsiz ilanlar önce işlenir.
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { fetchKariyerDetail } from "../collect/kariyer";
import { countNeedsDetail, fillDescriptions } from "../lib/job-detail";

const arg = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split("=")[1];
const log = (m: string) => console.log(`[${new Date().toISOString()}] ${m}`);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL açıkça verilmeli (örn. DATABASE_URL=postgres://... npm run backfill:details).");
  process.exit(1);
}
const minutes = Number(arg("minutes") ?? 0);
let left = Number(arg("limit") ?? Infinity); // en çok bu kadar ilan işle
const until = minutes > 0 ? Date.now() + minutes * 60_000 : Infinity;
const DELAY_MS = 1000; // kariyer.net'e nazik: saniyede en fazla 1 detay isteği (gece taramasındaki 400 ms'den yavaş)

const client = postgres(url, { max: 2, prepare: false, onnotice: () => {} });
// tsx CJS çıktısında üst düzey await yok: main() içine alındı.
async function main() {
try {
  const d = drizzle(client);
  log(`bekleyen: ${await countNeedsDetail(d)} ilan`);
  let total = 0;
  while (left > 0 && Date.now() < until) {
    const r = await fillDescriptions(d, until, fetchKariyerDetail, () => sleep(DELAY_MS), { all: true, limit: Math.min(200, left), log });
    total += r.filled;
    left -= r.filled;
    log(`parti bitti: ${r.filled} ilan işlendi, ${r.remaining} kaldı`);
    if (!r.filled) break; // kalan her şey hata veriyor (ağ/engel) ya da bitti: sonsuz döngü yok
  }
  log(`toplam ${total} ilan işlendi`);
} finally {
  await client.end();
}
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
