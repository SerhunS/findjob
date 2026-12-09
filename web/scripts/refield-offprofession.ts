// Saklı ilanlardan yazılım dışı mühendislik unvanlılara (Elektrik Elektronik, Bakım, Gıda... lib/fields isNonSoftwareEngineering) eskiden verilmiş yazılım alanlarını boşaltır.
// İlanlar silinmez (toplanmaya devam); yalnız alanı boşalır, böylece yazılım profillerinde görünmez. Varsayılan prova; `--apply` ile yazar.
// DATABASE_URL açıkça verilmeli (.env okunmaz): DATABASE_URL=... npm run db:refield [-- --apply]
import postgres from "postgres";
import { isNonSoftwareEngineering } from "../lib/fields";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL açıkça verilmeli (.env okunmaz). Örnek: DATABASE_URL=postgres://... npm run db:refield");
  process.exit(1);
}
const apply = process.argv.includes("--apply");
const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} });

async function main() {
  const rows = await sql<{ id: string; title: string }[]>`select id, title from job where cardinality(fields) > 0 and source not like 'manual%'`;
  const bad = rows.filter((r) => isNonSoftwareEngineering(r.title));
  console.log(`alanı dolu ${rows.length} ilan, yazılım dışı unvanlı ${bad.length}`);
  for (const r of bad.slice(0, 15)) console.log(`  örnek: ${r.title}`);
  if (!apply) return console.log("Prova. Yazmak için --apply ekle.");
  for (let i = 0; i < bad.length; i += 1000) await sql`update job set fields = '{}' where id in ${sql(bad.slice(i, i + 1000).map((r) => r.id))}`;
  console.log(`${bad.length} ilanın alanı boşaltıldı.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => sql.end());
