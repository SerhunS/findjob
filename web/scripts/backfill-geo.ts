// Mevcut ilanların konum sütunlarını (places, country_codes, work_mode, all_turkey, tr_eligible) lib/geo ile doldurur.
// Varsayılan prova: yalnızca sayar ve örnek gösterir. `--apply` ile yazar. Tekrar çalıştırılabilir (idempotent).
// DATABASE_URL açıkça verilmeli (.env okunmaz): DATABASE_URL=... npm run db:backfill-geo [-- --apply]
import postgres from "postgres";
import { jobGeo } from "../lib/geo";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL açıkça verilmeli (.env okunmaz). Örnek: DATABASE_URL=postgres://... npm run db:backfill-geo");
  process.exit(1);
}
const apply = process.argv.includes("--apply");
const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
const BATCH = 500;

type Row = { id: string; source: string; title: string; location: string | null; country: string | null; remote: boolean | null; description: string | null };

async function main() {
  let last = "";
  let total = 0;
  let changed = 0;
  let noPlace = 0;
  const modes = new Map<string, number>();
  const samples: string[] = [];
  for (;;) {
    const rows = await sql<Row[]>`select id, source, title, location, country, remote, left(description, 20000) as description from job where id > ${last} order by id limit ${BATCH}`;
    if (!rows.length) break;
    last = rows[rows.length - 1].id;
    const upd: [string, ReturnType<typeof jobGeo>][] = [];
    for (const r of rows) {
      const g = jobGeo(r);
      total++;
      if (!g.places.length && !g.allTurkey) noPlace++;
      modes.set(g.workMode ?? "-", (modes.get(g.workMode ?? "-") ?? 0) + 1);
      if (samples.length < 12 && r.location) samples.push(`${r.location} -> [${g.places.join(", ")}]${g.workMode ? ` ${g.workMode}` : ""}${g.allTurkey ? " tüm-TR" : ""}${g.trEligible ? ` tr:${g.trEligible}` : ""}`);
      upd.push([r.id, g]);
    }
    changed += upd.length;
    if (apply)
      await sql.begin(async (tx) => {
        for (const [id, g] of upd)
          await tx`update job set places = ${g.places}::text[], country_codes = ${g.countryCodes}::text[], work_mode = ${g.workMode}, all_turkey = ${g.allTurkey}, tr_eligible = ${g.trEligible} where id = ${id}`;
      });
  }
  console.log(`toplam ${total} ilan; yeri çözülemeyen ${noPlace}; çalışma şekli: ${[...modes].map(([k, v]) => `${k}=${v}`).join(" ")}`);
  for (const s of samples) console.log(`  örnek: ${s}`);
  console.log(apply ? `${changed} ilan güncellendi.` : "Prova. Yazmak için --apply ekle.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => sql.end());
