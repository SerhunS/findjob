// Yerel ölçüm: sentetik ~5000 açık ilan + bir kullanıcı ekler (bench- önekli), sayfa veri işlevlerinin süresini yazar.
// Kullanım: DATABASE_URL=postgres://.../test_db npx tsx scripts/bench-scores.ts [ilanSayısı]
// "Önce" = eski yol (en yeni 1500 aday + istek başına hazırlık/BM25), "sonra" = kayıtlı puan + SQL sayfalama.
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL tanımlı değil");
const N = Number(process.argv[2] ?? 5000);
const TECH = ["Python", "Java", "React", "Docker", "SQL", "Kubernetes", "Go", "TypeScript", "PostgreSQL", "AWS", "Redis", "Linux", "Git", "Node.js", "Spring", "Kafka"];
const U = "bench-user";

const time = async <T>(label: string, f: () => Promise<T>) => {
  const t = Date.now();
  const r = await f();
  console.log(`${label.padEnd(44)} ${String(Date.now() - t).padStart(6)} ms`);
  return r;
};

async function main() {
  const client = postgres(url!, { max: 2, prepare: false, onnotice: () => {} });
  await client`delete from job where id like 'bench-%'`;
  await client`delete from company where id like 'bench-%'`;
  await client`delete from "user" where id = ${U}`;
  await client`insert into "user" (id, name, email, role) values (${U}, 'Bench', 'bench@test.local', 'member')`;
  await client`insert into profile (user_id, seniority, fields, remote_ok, onboarding_step) values (${U}, '{junior,mid,intern}', '{all_engineering}', true, 3)`;
  await client`insert into fact (id, user_id, kind, data, sort) values ('bench-f1', ${U}, 'skill', ${client.json({ category: "Teknik", items: ["Python", "SQL", "Docker", "React", "PostgreSQL"] })}, 0)`;
  const cos = Array.from({ length: 400 }, (_, i) => ({ id: `bench-c${i}`, name: `Bench Firma ${i}`, normalized_name: `bench-firma-${i}`, source: "bench" }));
  await client`insert into company ${client(cos)}`;
  const sens = ["junior", "mid", "intern", "senior", "mid"];
  const fields = [["backend"], ["frontend"], ["devops"], ["data"], ["fullstack"]];
  for (let from = 0; from < N; from += 500) {
    const rows = Array.from({ length: Math.min(500, N - from) }, (_, k) => {
      const i = from + k;
      const lines = Array.from({ length: 40 }, (_, j) => `- ${TECH[(i + j * 7) % TECH.length]} ile ${["geliştirme", "bakım", "test", "izleme"][j % 4]} deneyimi, takım çalışması ve iletişim becerisi`);
      return {
        id: `bench-j${i}`, source: "remotive", external_id: `bench-${i}`, url: "https://ilan.example/x", title: `${["Backend", "Frontend", "DevOps", "Data", "Fullstack"][i % 5]} Developer ${i}`, company_id: `bench-c${i % 400}`, company_name: `Bench Firma ${i % 400}`,
        seniority: sens[i % 5], fields: `{${fields[i % 5].join(",")}}`, description: `Responsibilities:\n${lines.join("\n")}\n\nRequirements:\n- ${2 + (i % 4)}+ years of experience\n- ${TECH[i % 16]}, ${TECH[(i * 5) % 16]}`,
        first_seen_at: new Date(Date.now() - (i % 30) * 86_400_000 - i * 1000).toISOString(), last_seen_at: new Date().toISOString(),
      };
    });
    await client`insert into job ${client(rows)}`;
  }
  await client.end();

  // Modüller DATABASE_URL okur: sonradan içe aktarılır.
  const { db, closeDb } = await import("../db");
  const { and, desc, eq, sql } = await import("drizzle-orm");
  const { company, job } = await import("../db/schema");
  const { jobConditions, getProfileDefaults, parseJobParams, jobOrder, searchJobs } = await import("../lib/job-query");
  const { scoreJobs } = await import("../lib/score");
  const { getScoreProfile } = await import("../lib/score-data");
  const { computeUserScores, ensureFresh } = await import("../lib/score-store");
  const { searchFirms } = await import("../lib/firm-query");
  void desc;
  const defaults = await getProfileDefaults(U);
  const f = parseJobParams({ sekme: "tumu" }, defaults);
  console.log(`açık ilan: ${(await db.select({ n: sql<number>`count(*)::int` }).from(job))[0].n}, N=${N}`);

  console.log("--- ÖNCE (eski yol: en yeni 1500 aday + istek başına puanlama; sayfa verisi)");
  await time("eski /ilanlar sayfa verisi", async () => {
    const sp = (await getScoreProfile(U))!;
    const cand = await db
      .select({ id: job.id, title: job.title, fields: job.fields, seniority: job.seniority, remote: job.remote, description: sql<string | null>`left(${job.description}, 4000)`, postedAt: job.postedAt, firstSeenAt: job.firstSeenAt, source: job.source, verifiedAt: job.verifiedAt, coVerified: company.verifiedAt })
      .from(job)
      .leftJoin(company, eq(company.id, job.companyId))
      .where(and(...jobConditions({ ...f, tab: "tumu" }, new Date(), true)))
      .orderBy(...jobOrder("tumu"))
      .limit(1500);
    return scoreJobs(sp, cand);
  });

  console.log("--- SONRA");
  await time("ilk hesap (computeUserScores, tüm kümeyle)", () => computeUserScores(U));
  await time("ensureFresh (güncel)", () => ensureFresh(U));
  const sets = [["/ilanlar tümü, puan, sayfa 1", { ...f, page: 1 }], ["/ilanlar tümü, puan, sayfa 5", { ...f, page: 5 }], ["/ilanlar yeni, puan", { ...parseJobParams({ sekme: "yeni" }, defaults), page: 1 }]] as const;
  for (const [label, ff] of sets) await time(`${label} (ensureFresh + searchJobs)`, async () => { const s = await ensureFresh(U); return searchJobs(ff, U, new Date(), s); });
  await time("/firmalar ilanlı, sayfa 1", () => searchFirms({ active: "ilanli", q: "", places: [], page: 1 }, U));
  await time("/firmalar tümü, sayfa 2", () => searchFirms({ active: "tumu", q: "", places: [], page: 2 }, U));

  const c2 = postgres(url!, { max: 1, prepare: false });
  await c2`delete from job where id like 'bench-%'`;
  await c2`delete from company where id like 'bench-%'`;
  await c2`delete from "user" where id = ${U}`;
  await c2.end();
  await closeDb();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
