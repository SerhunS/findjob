// V3 geri doldurma. Varsayılan prova: yalnızca sayar/örnek yazar. `--apply` ile yazar.
// DATABASE_URL açıkça verilmeli (.env okunmaz):
//   DATABASE_URL=... npm run db:backfill-names [-- --apply]      company.display_name
//   DATABASE_URL=... npm run db:backfill-clusters [-- --apply]   job.cluster_id
import postgres from "postgres";
import { displayCompanyName } from "../lib/company-name";
import { clusterId } from "../lib/job-cluster";

const what = process.argv[2];
const url = process.env.DATABASE_URL;
if (!url || (what !== "names" && what !== "clusters")) {
  console.error("Kullanım: DATABASE_URL=postgres://... tsx scripts/backfill-v3.ts names|clusters [--apply] (.env okunmaz)");
  process.exit(1);
}
const apply = process.argv.includes("--apply");
const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
const BATCH = 1000;

async function names() {
  const rows = await sql<{ id: string; name: string; display_name: string | null }[]>`select id, name, display_name from company`;
  const todo = rows.map((r) => ({ id: r.id, name: r.name, d: displayCompanyName(r.name) })).filter((r, i) => r.d && r.d !== rows[i].display_name);
  console.log(`${rows.length} firma, güncellenecek ${todo.length}`);
  for (const r of todo.slice(0, 15)) console.log(`  ${r.name}  ->  ${r.d}`);
  if (!apply) return;
  for (let i = 0; i < todo.length; i += BATCH) {
    const part = todo.slice(i, i + BATCH);
    await sql`update company set display_name = v.d from (values ${sql(part.map((r) => [r.id, r.d]))}) as v(id, d) where company.id = v.id`;
  }
  console.log(`${todo.length} firma güncellendi.`);
}

async function clusters() {
  const rows = await sql<{ id: string; company_name: string | null; title: string; location: string | null; country: string | null; cluster_id: string | null }[]>`
    select id, company_name, title, location, country, cluster_id from job`;
  const todo = rows
    .map((r) => ({ id: r.id, c: clusterId({ companyName: r.company_name, title: r.title, location: r.location, country: r.country }), old: r.cluster_id }))
    .filter((r) => r.c !== r.old);
  const groups = new Map<string, number>();
  for (const r of rows) {
    const c = clusterId({ companyName: r.company_name, title: r.title, location: r.location, country: r.country });
    if (c) groups.set(c, (groups.get(c) ?? 0) + 1);
  }
  const dup = [...groups.values()].filter((n) => n > 1);
  console.log(`${rows.length} ilan, güncellenecek ${todo.length}; tekrar kümesi ${dup.length} (${dup.reduce((a, b) => a + b, 0)} ilan)`);
  if (!apply) return;
  for (let i = 0; i < todo.length; i += BATCH) {
    const part = todo.slice(i, i + BATCH);
    await sql`update job set cluster_id = v.c from (values ${sql(part.map((r) => [r.id, r.c]))}) as v(id, c) where job.id = v.id`;
  }
  console.log(`${todo.length} ilan güncellendi.`);
}

(what === "names" ? names() : clusters())
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => sql.end());
