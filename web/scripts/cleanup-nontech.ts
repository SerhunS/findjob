// Saklı ilanlardan teknik olmayanları siler. Varsayılan prova: yalnızca sayar. `--apply` ile siler.
// DATABASE_URL açıkça verilmeli (.env dosyaları okunmaz): DATABASE_URL=... npm run db:cleanup-nontech [-- --apply]
import postgres from "postgres";
import { isNonTechStored } from "../collect/prepare";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL açıkça verilmeli (.env okunmaz). Örnek: DATABASE_URL=postgres://... npm run db:cleanup-nontech");
  process.exit(1);
}
const apply = process.argv.includes("--apply");
const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} });

async function main() {
  const rows = await sql<{ id: string; source: string; title: string; description: string | null; applied: boolean }[]>`
    select id, source, title, description, exists (select 1 from application a where a.job_id = job.id) as applied from job`;
  const bad = rows.filter((r) => isNonTechStored(r));
  // Başvurusu olan ilan silinmez (başvuru kaydı da giderdi).
  const del = bad.filter((r) => !r.applied);
  const bySource = new Map<string, number>();
  for (const r of del) bySource.set(r.source.split(":")[0], (bySource.get(r.source.split(":")[0]) ?? 0) + 1);
  console.log(`toplam ${rows.length} ilan, teknik olmayan ${bad.length}, silinecek ${del.length} (başvurusu olan ${bad.length - del.length} atlandı)`);
  for (const [k, n] of bySource) console.log(`  ${k}: ${n}`);
  for (const r of del.slice(0, 15)) console.log(`  örnek: ${r.title}`);
  if (!apply) console.log("Prova. Silmek için --apply ekle.");
  else {
    const ids = del.map((r) => r.id);
    await sql.begin(async (tx) => {
      for (let i = 0; i < ids.length; i += 1000) {
        const part = ids.slice(i, i + 1000);
        await tx`delete from vote where target_type = 'job' and target_id in ${tx(part)}`;
        await tx`delete from job where id in ${tx(part)}`;
      }
    });
    console.log(`${ids.length} ilan silindi.`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => sql.end());
