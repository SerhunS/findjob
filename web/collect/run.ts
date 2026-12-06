// İlan toplama çekirdeği: kariyer.net + Remotive + Greenhouse/Lever/Ashby -> Postgres. Tekrar çalıştırılabilir (idempotent).
// CLI (scripts/collect.ts), Vercel cron (/api/cron/collect) ve admin "Şimdi tara" aynı işlevi çağırır.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { and, inArray, isNull, lt, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { company, job } from "../db/schema";
import { COLLECT_LOCK_KEY } from "../lib/constants";
import { jobGeo } from "../lib/geo";
import boardsJson from "./boards.json";
import { fetchApify } from "./apify";
import { dropNonTech } from "./ai-titles";
import { fetchJSearch } from "./jsearch";
import { buildQueries, rotate, type ProfileCombo } from "./queries";
import { fetchBoard, parseGreenhouse, type BoardType } from "./boards";
import { fetchKariyer, fetchKariyerDetail, kariyerDetailDelay, KARIYER_SOURCE } from "./kariyer";
import { displayCompanyName } from "../lib/company-name";
import { clusterId } from "../lib/job-cluster";
import { normalizeCompanyName, type RawJob } from "./normalize";
import { isNonTechStored, keepOrMaybe, prepareJob } from "./prepare";
import { fetchRemotive, parseRemotive, REMOTIVE_SOURCE } from "./remotive";

const STALE_DAYS = 7;
const DETAIL_CAP = 400; // süresiz (CLI) koşuda en fazla bu kadar kariyer.net ilan detayı
const DETAIL_CAP_DEADLINE = 120; // Vercel fonksiyonunda (süre sınırlı) daha az
const WRITE_RESERVE_MS = 60_000; // yazma + son isteğin zaman aşımı için ayrılan pay; yeni istek bundan önce durur
const CHUNK = 200;

export type SourceSummary = { name: string; fetched: number; kept: number; inserted: number; updated: number; closed: number; errors: number; error?: string; requests?: number };
export type Summary = { startedAt: string; durationMs: number; partial: boolean; companies: number; sources: SourceSummary[] };
export type CollectOpts = { deadlineMs?: number; log?: (s: string) => void };
// oneShot: dönüşümlü aramalar (JSearch/Apify); tam liste vermez, bu yüzden hiçbir zaman ilan kapatmaz ve "kısmi" sayılmaz.
type Run = { jobs: RawJob[]; closable: boolean; oneShot?: boolean; requests?: number; error?: string };
type SourceRun = Run & { name: string };
type Src = { name: string; run: () => Promise<Run> };
const JSEARCH_QUERIES = 6; // JSearch ücretsiz plan: ayda 200 istek -> gecede en fazla 6

const chunks = <T>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const fixture = (n: string) => JSON.parse(readFileSync(join(process.cwd(), "collect", "fixtures", `${n}.json`), "utf8"));

function sources(log: (m: string) => void, until: number, combos: ProfileCombo[]): Src[] {
  // shortcut: COLLECT_FIXTURES yalnızca e2e (playwright webServer env) içindir; üretimde tanımlı olmamalı.
  if (process.env.COLLECT_FIXTURES === "1")
    return [
      { name: REMOTIVE_SOURCE, run: async () => ({ jobs: parseRemotive(fixture("remotive")), closable: true }) },
      { name: "greenhouse:fx", run: async () => ({ jobs: parseGreenhouse(fixture("greenhouse"), "fx"), closable: true }) },
    ];
  const boards = boardsJson as unknown as Record<BoardType, string[]>;
  const list: Src[] = [
    {
      name: KARIYER_SOURCE,
      run: async () => {
        const r = await fetchKariyer(log, until);
        // Yarım kalan yürüyüşte (sayfa hatası/üst sınır/süre) kapanış yapılmaz.
        return { jobs: r.jobs, closable: r.complete };
      },
    },
    { name: REMOTIVE_SOURCE, run: async () => ({ jobs: await fetchRemotive(), closable: true }) },
  ];
  for (const type of ["greenhouse", "lever", "ashby"] as const)
    for (const slug of boards[type] ?? []) list.push({ name: `${type}:${slug}`, run: async () => ({ jobs: await fetchBoard(type, slug), closable: true }) });
  // LinkedIn kapsamı: anahtarlar yoksa kaynaklar hiç eklenmez.
  const queries = buildQueries(combos);
  const jsKey = process.env.RAPIDAPI_KEY;
  if (jsKey) list.splice(2, 0, { name: "jsearch", run: async () => ({ ...(await fetchJSearch(rotate(queries, JSEARCH_QUERIES), jsKey, until)), closable: false, oneShot: true }) });
  const apKey = process.env.APIFY_TOKEN;
  if (apKey) list.push({ name: "linkedin:apify", run: async () => ({ ...(await fetchApify(rotate(queries, 2), apKey, until)), closable: false, oneShot: true }) });
  return list;
}

export async function runCollection(opts: CollectOpts = {}): Promise<Summary> {
  const log = opts.log ?? (() => {});
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL tanımlı değil");
  const t0 = Date.now();
  const limited = opts.deadlineMs != null;
  const until = limited ? t0 + opts.deadlineMs! - WRITE_RESERVE_MS : Infinity;
  const client = postgres(url, { max: 3, prepare: false, onnotice: () => {} });
  try {
    const db = drizzle(client);
    const startedAt = new Date(t0);
    const per = new Map<string, SourceSummary>();
    const stat = (name: string) => {
      let s = per.get(name);
      if (!s) per.set(name, (s = { name, fetched: 0, kept: 0, inserted: 0, updated: 0, closed: 0, errors: 0 }));
      return s;
    };
    let partial = false;

    // 1) Çek (bir kaynağın hatası diğerlerini durdurmaz)
    const combos = await client<ProfileCombo[]>`select seniority, fields from profile`;
    const closable = new Set<string>();
    const kept: RawJob[] = [];
    for (const src of sources(log, until, combos)) {
      const s = stat(src.name);
      if (Date.now() >= until) {
        partial = true;
        s.errors++;
        s.error = "süre doldu, başlatılmadı";
        continue;
      }
      try {
        const r: SourceRun = { name: src.name, ...(await src.run()) };
        const k = r.jobs.filter(keepOrMaybe);
        s.fetched = r.jobs.length;
        s.kept = k.length;
        kept.push(...k);
        if (r.requests != null) s.requests = r.requests;
        if (r.error) {
          s.errors++;
          s.error = r.error;
        }
        if (r.closable) closable.add(src.name);
        else if (!r.oneShot) partial = true; // kariyer.net yarım kaldı
        log(`kaynak ${r.name}: ${r.jobs.length} ilan çekildi, ${k.length} teknik/staj ilan kaldı`);
      } catch (e) {
        s.errors++;
        s.error = (e as Error).message;
        log(`kaynak ${src.name} HATA: ${s.error}`);
      }
    }

    // 2) Tekilleştir (kaynak + dış kimlik)
    const byKey = new Map<string, RawJob>();
    for (const j of kept) byKey.set(`${j.source}\u0000${j.externalId}`, j);
    let jobs = [...byKey.values()];

    // 3) kariyer.net açıklamaları: yalnızca açıklaması henüz olmayan ilanlar, üst sınırla
    const kariyer = jobs.filter((j) => j.source === KARIYER_SOURCE);
    if (kariyer.length) {
      const have = new Set<string>();
      for (const part of chunks(kariyer.map((j) => j.externalId), 1000)) {
        const rows = await client<{ external_id: string }[]>`select external_id from job where source = ${KARIYER_SOURCE} and description is not null and external_id in ${client(part)}`;
        for (const r of rows) have.add(r.external_id);
      }
      const need = kariyer.filter((j) => !have.has(j.externalId)).slice(0, limited ? DETAIL_CAP_DEADLINE : DETAIL_CAP);
      let ok = 0;
      let misses = 0;
      for (const j of need) {
        if (Date.now() >= until) {
          log("kariyer.net detay: süre doldu, açıklama çekme durduruldu");
          break;
        }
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
    }
    // Açıklama sonrası teknik olmayanlar elenir; belirsiz unvanlara yapay zekâ varsa o karar verir.
    // shortcut: onaylanan belirsizler her gece yeniden sorulur; sayıları küçük, önbellek gerekirse eklenir.
    jobs = await dropNonTech(jobs);

    // 4) Firmalar
    const names = new Map<string, string>(); // normalized -> görünen ad
    for (const j of jobs) {
      const n = normalizeCompanyName(j.companyName);
      if (n && !names.has(n)) names.set(n, j.companyName!.trim());
    }
    for (const part of chunks([...names], CHUNK)) {
      await db
        .insert(company)
        .values(part.map(([normalizedName, name]) => ({ id: randomUUID(), name, displayName: displayCompanyName(name), normalizedName, source: "collect" })))
        .onConflictDoNothing({ target: company.normalizedName });
    }
    const companyId = new Map<string, string>();
    for (const part of chunks([...names.keys()], 1000)) {
      const rows = await db.select({ id: company.id, n: company.normalizedName }).from(company).where(inArray(company.normalizedName, part));
      for (const r of rows) companyId.set(r.n, r.id);
    }

    // 5) İlanlar: ekle ya da güncelle (first_seen_at korunur, last_seen_at yenilenir, kapalıysa yeniden açılır)
    for (const part of chunks(jobs, CHUNK)) {
      const rows = part.map(prepareJob).map((p) => ({
        id: randomUUID(),
        source: p.source,
        externalId: p.externalId,
        url: p.url,
        title: p.title,
        companyId: companyId.get(normalizeCompanyName(p.companyName) ?? "") ?? null,
        companyName: p.companyName,
        clusterId: clusterId(p),
        location: p.location,
        country: p.country,
        remote: p.remote,
        ...jobGeo(p),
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
            clusterId: sql`excluded.cluster_id`,
            location: sql`excluded.location`,
            country: sql`excluded.country`,
            remote: sql`excluded.remote`,
            places: sql`excluded.places`,
            countryCodes: sql`excluded.country_codes`,
            workMode: sql`excluded.work_mode`,
            allTurkey: sql`excluded.all_turkey`,
            // Açıklama gelmediyse uygunluk eski açıklamadan hesaplanmış olabilir; onu koru.
            trEligible: sql`case when excluded.description is null and ${job.description} is not null then ${job.trEligible} else excluded.tr_eligible end`,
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
      for (const r of res) stat(r.source)[r.inserted ? "inserted" : "updated"]++;
    }

    // 6) Kapat: yalnızca tam tamamlanan kaynaklarda, STALE_DAYS gündür görülmeyenler
    if (closable.size) {
      const cutoff = new Date(startedAt.getTime() - STALE_DAYS * 86_400_000);
      const closed = await db
        .update(job)
        .set({ closedAt: startedAt })
        .where(and(inArray(job.source, [...closable]), isNull(job.closedAt), lt(job.lastSeenAt, cutoff)))
        .returning({ source: job.source });
      for (const r of closed) stat(r.source).closed++;
      log(`kapatıldı: ${closed.length} ilan (${STALE_DAYS} gündür görülmedi)`);
    }

    // 7) Temizlik: kural değişince eskiden saklanmış teknik olmayan ilanlar silinir (başvurusu olan hariç). İdempotent.
    const stored = await db.execute<{ id: string; source: string; title: string; description: string | null }>(
      sql`select id, source, title, description from job where not exists (select 1 from application a where a.job_id = job.id)`,
    );
    const nonTech = [...stored].filter((r) => isNonTechStored(r)).map((r) => r.id);
    for (const part of chunks(nonTech, 500)) {
      await db.execute(sql`delete from vote where target_type = 'job' and target_id in (${sql.join(part.map((x) => sql`${x}`), sql`, `)})`);
      await db.delete(job).where(inArray(job.id, part));
    }
    if (nonTech.length) log(`temizlik: ${nonTech.length} teknik olmayan ilan silindi`);

    const sum = { startedAt: startedAt.toISOString(), durationMs: Date.now() - t0, partial, companies: names.size, sources: [...per.values()] };
    log(`bitti: ${sum.sources.reduce((a, s) => a + s.inserted + s.updated, 0)} ilan işlendi, ${sum.sources.reduce((a, s) => a + s.errors, 0)} kaynak hatası, ${names.size} firma`);
    return sum;
  } finally {
    await client.end();
  }
}

export type Trigger = "cron" | "admin" | "cli";

/** Aynı anda tek tarama: pg_try_advisory_xact_lock bir işlem içinde tutulur (havuzlayıcıda oturum kilidi güvenilmez). Kilit doluysa null. */
export async function runLocked(trigger: Trigger, opts: CollectOpts = {}): Promise<Summary | null> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL tanımlı değil");
  const client = postgres(url, { max: 2, prepare: false, onnotice: () => {} });
  try {
    return await client.begin(async (tx) => {
      const [{ ok }] = await tx<{ ok: boolean }[]>`select pg_try_advisory_xact_lock(${COLLECT_LOCK_KEY}) as ok`;
      if (!ok) return null;
      const started = new Date();
      const summary = await runCollection(opts);
      // shortcut: tarama patlarsa collect_run satırı yazılmaz (hata çağırana gider).
      await tx`insert into collect_run (id, started_at, finished_at, trigger, summary) values (${randomUUID()}, ${started}, now(), ${trigger}, ${tx.json(summary as never)})`;
      return summary;
    });
  } finally {
    await client.end();
  }
}
