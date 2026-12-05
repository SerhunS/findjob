// Gece ilan toplama: kariyer.net + Remotive + Greenhouse/Lever/Ashby -> Postgres. Tekrar çalıştırılabilir (idempotent).
import { loadEnv } from "./env";
loadEnv();
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { and, inArray, isNull, lt, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { company, job } from "../db/schema";
import { fetchBoard, type BoardType } from "../collect/boards";
import { fetchKariyer, fetchKariyerDetail, kariyerDetailDelay, KARIYER_SOURCE } from "../collect/kariyer";
import { normalizeCompanyName, type RawJob } from "../collect/normalize";
import { keepJob, prepareJob } from "../collect/prepare";
import { fetchRemotive, REMOTIVE_SOURCE } from "../collect/remotive";

const STALE_DAYS = 7;
const DETAIL_CAP = 400; // gecede en fazla bu kadar kariyer.net ilan detayı
const CHUNK = 200;

type SourceRun = { name: string; jobs: RawJob[]; closable: string[] };
const log = (m: string) => console.log(`[${new Date().toISOString()}] ${m}`);
const chunks = <T>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

async function sources(): Promise<(() => Promise<SourceRun>)[]> {
  const boards = JSON.parse(readFileSync(new URL("../collect/boards.json", import.meta.url), "utf8")) as Record<BoardType, string[]>;
  const list: (() => Promise<SourceRun>)[] = [
    async () => {
      const r = await fetchKariyer(log);
      // Yarım kalan yürüyüşte (sayfa hatası/üst sınır) kapanış yapılmaz.
      return { name: KARIYER_SOURCE, jobs: r.jobs, closable: r.complete ? [KARIYER_SOURCE] : [] };
    },
    async () => ({ name: REMOTIVE_SOURCE, jobs: await fetchRemotive(), closable: [REMOTIVE_SOURCE] }),
  ];
  for (const type of ["greenhouse", "lever", "ashby"] as const)
    for (const slug of boards[type] ?? [])
      list.push(async () => {
        const jobs = await fetchBoard(type, slug);
        return { name: `${type}:${slug}`, jobs, closable: [`${type}:${slug}`] };
      });
  return list;
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL tanımlı değil");
  const client = postgres(url, { max: 3, prepare: false, onnotice: () => {} });
  const db = drizzle(client);
  const startedAt = new Date();

  // 1) Çek (bir kaynağın hatası diğerlerini durdurmaz)
  const closable: string[] = [];
  const kept: RawJob[] = [];
  let failed = 0;
  const runs = await sources();
  for (const run of runs) {
    const label = "kaynak";
    try {
      const r = await run();
      const k = r.jobs.filter(keepJob);
      kept.push(...k);
      closable.push(...r.closable);
      log(`${label} ${r.name}: ${r.jobs.length} ilan çekildi, ${k.length} teknik/staj ilan kaldı`);
    } catch (e) {
      failed++;
      log(`${label} HATA: ${(e as Error).message}`);
    }
  }

  // 2) Tekilleştir (kaynak + dış kimlik)
  const byKey = new Map<string, RawJob>();
  for (const j of kept) byKey.set(`${j.source}\u0000${j.externalId}`, j);
  let jobs = [...byKey.values()];

  // 3) kariyer.net açıklamaları: yalnızca açıklaması henüz olmayan ilanlar, gecelik üst sınırla
  const kariyer = jobs.filter((j) => j.source === KARIYER_SOURCE);
  if (kariyer.length) {
    const have = new Set<string>();
    for (const part of chunks(kariyer.map((j) => j.externalId), 1000)) {
      const rows = await client<{ external_id: string }[]>`select external_id from job where source = ${KARIYER_SOURCE} and description is not null and external_id in ${client(part)}`;
      for (const r of rows) have.add(r.external_id);
    }
    const need = kariyer.filter((j) => !have.has(j.externalId)).slice(0, DETAIL_CAP);
    let ok = 0;
    let misses = 0;
    for (const j of need) {
      try {
        j.description = await fetchKariyerDetail(j.externalId);
        ok++;
        misses = 0;
      } catch {
        if (++misses >= 5) {
          log("kariyer.net detay: üst üste 5 hata, açıklama çekme durduruldu");
          break;
        }
      }
      await kariyerDetailDelay();
    }
    if (need.length) log(`kariyer.net detay: ${ok}/${need.length} açıklama alındı`);
    // Açıklama sonrası teknik olmayanlar (ör. genel unvan) yeniden süzülür.
    jobs = jobs.filter(keepJob);
  }

  // 4) Firmalar
  const names = new Map<string, string>(); // normalized -> görünen ad
  for (const j of jobs) {
    const n = normalizeCompanyName(j.companyName);
    if (n && !names.has(n)) names.set(n, j.companyName!.trim());
  }
  for (const part of chunks([...names], CHUNK)) {
    await db
      .insert(company)
      .values(part.map(([normalizedName, name]) => ({ id: randomUUID(), name, normalizedName, source: "collect" })))
      .onConflictDoNothing({ target: company.normalizedName });
  }
  const companyId = new Map<string, string>();
  for (const part of chunks([...names.keys()], 1000)) {
    const rows = await db.select({ id: company.id, n: company.normalizedName }).from(company).where(inArray(company.normalizedName, part));
    for (const r of rows) companyId.set(r.n, r.id);
  }

  // 5) İlanlar: ekle ya da güncelle (first_seen_at korunur, last_seen_at yenilenir, kapalıysa yeniden açılır)
  const stats = new Map<string, { total: number; added: number }>();
  for (const part of chunks(jobs, CHUNK)) {
    const rows = part.map(prepareJob).map((p) => ({
      id: randomUUID(),
      source: p.source,
      externalId: p.externalId,
      url: p.url,
      title: p.title,
      companyId: companyId.get(normalizeCompanyName(p.companyName) ?? "") ?? null,
      companyName: p.companyName,
      location: p.location,
      country: p.country,
      remote: p.remote,
      seniority: p.seniority,
      fields: p.fields,
      description: p.description,
      postedAt: p.postedAt,
      lastSeenAt: startedAt,
      closedAt: null,
    }));
    const res = await db
      .insert(job)
      .values(rows)
      .onConflictDoUpdate({
        target: [job.source, job.externalId],
        set: {
          url: sql`excluded.url`,
          title: sql`excluded.title`,
          companyId: sql`excluded.company_id`,
          companyName: sql`excluded.company_name`,
          location: sql`excluded.location`,
          country: sql`excluded.country`,
          remote: sql`excluded.remote`,
          postedAt: sql`coalesce(excluded.posted_at, ${job.postedAt})`,
          // Açıklama gelmediyse eskisi ve ondan türeyen seviye/alan korunur.
          description: sql`coalesce(excluded.description, ${job.description})`,
          seniority: sql`case when excluded.description is null and ${job.description} is not null then ${job.seniority} else excluded.seniority end`,
          fields: sql`case when excluded.description is null and ${job.description} is not null then ${job.fields} else excluded.fields end`,
          lastSeenAt: sql`excluded.last_seen_at`,
          closedAt: sql`null`,
        },
      })
      .returning({ source: job.source, inserted: sql<boolean>`(xmax = 0)` });
    for (const r of res) {
      const s = stats.get(r.source) ?? { total: 0, added: 0 };
      s.total++;
      if (r.inserted) s.added++;
      stats.set(r.source, s);
    }
  }
  for (const [s, v] of [...stats].sort()) log(`yazıldı ${s}: ${v.total} ilan, ${v.added} yeni`);

  // 6) Kapat: yalnızca bu koşuda başarılı kaynaklarda, ${STALE_DAYS} gündür görülmeyenler
  if (closable.length) {
    const cutoff = new Date(startedAt.getTime() - STALE_DAYS * 86_400_000);
    const closed = await db
      .update(job)
      .set({ closedAt: startedAt })
      .where(and(inArray(job.source, closable), isNull(job.closedAt), lt(job.lastSeenAt, cutoff)))
      .returning({ id: job.id });
    log(`kapatıldı: ${closed.length} ilan (${STALE_DAYS} gündür görülmedi)`);
  }

  const added = [...stats.values()].reduce((a, s) => a + s.added, 0);
  log(`bitti: ${jobs.length} ilan işlendi, ${added} yeni, ${failed} kaynak hatası, ${names.size} firma`);
  await client.end();
  // Tüm kaynaklar başarısızsa iş kırmızı olsun; kısmi hata yeşil kalır (log'da görünür).
  if (failed > 0 && failed === runs.length) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
