// İlan toplama çekirdeği: kariyer.net + Remotive + Greenhouse/Lever/Ashby -> Postgres. Tekrar çalıştırılabilir (idempotent).
// CLI (scripts/collect.ts), Vercel cron (/api/cron/collect) ve admin "Şimdi tara" aynı işlevi çağırır.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { and, inArray, isNull, lt, sql, type AnyColumn } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { company, job } from "../db/schema";
import { COLLECT_LOCK_KEY } from "../lib/constants";
import { jobGeo } from "../lib/geo";
import boardsJson from "./boards.json";
import { fetchApify, type ApifyPending } from "./apify";
import { dropNonTech } from "./ai-titles";
import { fetchJSearch } from "./jsearch";
import { buildQueries, type ProfileCombo } from "./queries";
import { addUsed, type Db, dailyBudget, getCursor, getState, getUsed, monthlyLimit, pick, setCursor, setState } from "./quota";
import { BOARD_TYPES, boardEntry, fetchBoard, parseGreenhouse, parseWorkable, type BoardType } from "./boards";
import { fetchKariyer, fetchKariyerDetail, kariyerDetailDelay, KARIYER_SOURCE } from "./kariyer";
import { displayCompanyName } from "../lib/company-name";
import { clusterId } from "../lib/job-cluster";
import { normalizeCompanyName, type RawJob } from "./normalize";
import { checkLiveness } from "../lib/liveness";
import { runJobAnalysis } from "../lib/job-analysis-db";
import { runSeniorityAI } from "../lib/seniority-ai";
import { recomputeAll } from "../lib/score-store";
import { isNonTechStored, keepOrMaybe, prepareJob, type LeveledJob } from "./prepare";
import { ARBEITNOW_SOURCE, fetchArbeitnow, fetchRemoteOk, parseArbeitnow, parseRemoteOk, REMOTEOK_SOURCE } from "./remote";

// Artık çekilmeyen kaynaklar: açık ilanları her koşuda kapanış adayıdır (STALE_DAYS sonra kapanır). Remotive: şartları yeniden yayını yasaklıyor.
const RETIRED_SOURCES = ["remotive"];

const STALE_DAYS = 7;
const DETAIL_CAP = 1500; // süresiz (CLI) koşuda en fazla bu kadar kariyer.net ilan detayı
const DETAIL_CAP_DEADLINE = 400; // Vercel fonksiyonunda (süre sınırlı); asıl sınır süredir, ~1 sn/detay
const LIVENESS_RESERVE_MS = 30_000; // detay çekme canlılık denetimine bu kadar süre bırakır (yalnız süreli koşuda)
const LIVENESS_CAP = 600;
const LIVENESS_CAP_DEADLINE = 150;
const WRITE_RESERVE_MS = 60_000; // yazma + son isteğin zaman aşımı için ayrılan pay; yeni istek bundan önce durur
const CHUNK = 200;

export type SourceSummary = { name: string; fetched: number; kept: number; inserted: number; updated: number; closed: number; errors: number; error?: string; requests?: number };
export type Summary = { startedAt: string; durationMs: number; partial: boolean; companies: number; sources: SourceSummary[] };
export type CollectOpts = { deadlineMs?: number; log?: (s: string) => void };
// oneShot: dönüşümlü aramalar (JSearch/Apify); tam liste vermez, bu yüzden hiçbir zaman ilan kapatmaz ve "kısmi" sayılmaz.
type Run = { jobs: RawJob[]; closable: boolean; oneShot?: boolean; requests?: number; error?: string };
type SourceRun = Run & { name: string };
type Src = { name: string; run: () => Promise<Run> };

// Açıklaması bu turda gelmediyse (eski satırda varsa) açıklamadan türeyen sütun eskisini korur.
// shortcut: seniority_source = 'user' (elle seçim) henüz yazılmıyor; yazılmaya başlayınca burada korunmalı.
const keepOld = (col: AnyColumn, name: string) => sql`case when excluded.description is null and ${job.description} is not null then ${col} else excluded.${sql.raw(name)} end`;
// S5: yapay zekâ/kullanıcı seviyesi, kurallar yine "belirsiz" derse ezilmez.
const keepAi = (col: AnyColumn, name: string) => sql`case when ${job.senioritySource} in ('ai', 'user') and excluded.seniority = 'unknown' then ${col} else ${keepOld(col, name)} end`;
const chunks = <T>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const fixture = (n: string) => JSON.parse(readFileSync(join(process.cwd(), "collect", "fixtures", `${n}.json`), "utf8"));

function sources(log: (m: string) => void, until: number, combos: ProfileCombo[], db: Db): Src[] {
  // shortcut: COLLECT_FIXTURES yalnızca e2e (playwright webServer env) içindir; üretimde tanımlı olmamalı.
  if (process.env.COLLECT_FIXTURES === "1")
    return [
      { name: REMOTEOK_SOURCE, run: async () => ({ jobs: parseRemoteOk(fixture("remoteok")), closable: true }) },
      { name: ARBEITNOW_SOURCE, run: async () => ({ jobs: parseArbeitnow(fixture("arbeitnow")), closable: true }) },
      { name: "greenhouse:fx", run: async () => ({ jobs: parseGreenhouse(fixture("greenhouse"), "fx"), closable: true }) },
      { name: "workable:fx", run: async () => ({ jobs: parseWorkable(fixture("workable"), "fx"), closable: true }) },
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
    { name: REMOTEOK_SOURCE, run: async () => ({ jobs: await fetchRemoteOk(), closable: true }) },
    { name: ARBEITNOW_SOURCE, run: async () => ({ jobs: await fetchArbeitnow(), closable: true }) },
  ];
  for (const type of BOARD_TYPES)
    for (const entry of boards[type] ?? []) list.push({ name: `${type}:${boardEntry(entry).slug}`, run: async () => ({ jobs: await fetchBoard(type, entry), closable: true }) });
  // LinkedIn kapsamı: anahtarlar yoksa kaynaklar hiç eklenmez. Aylık kota gecelere eşit bölünür (collect/quota.ts).
  const queries = buildQueries(combos);
  const jsKey = process.env.RAPIDAPI_KEY;
  if (jsKey)
    list.splice(2, 0, {
      name: "jsearch",
      run: async () => {
        const n = dailyBudget(monthlyLimit("jsearch"), await getUsed(db, "jsearch"));
        if (!n) return { jobs: [], closable: false, oneShot: true, error: "aylık JSearch kotası doldu" };
        const cursor = await getCursor(db, "jsearch");
        const r = await fetchJSearch(pick(queries, n, cursor), jsKey, until, fetch, log);
        await addUsed(db, "jsearch", r.used ?? r.requests);
        await setCursor(db, "jsearch", cursor + (r.done ?? 0));
        return { ...r, closable: false, oneShot: true };
      },
    });
  const apKey = process.env.APIFY_TOKEN;
  if (apKey)
    list.push({
      name: "linkedin:apify",
      run: async () => {
        const pending = await getState<ApifyPending>(db, "apify:pending");
        // Bekleyen koşunun verisini almak kota harcamaz; yeni koşu payı kalan kotaya göre.
        const n = dailyBudget(monthlyLimit("apify"), await getUsed(db, "apify"));
        const cursor = await getCursor(db, "apify");
        const r = await fetchApify(pick(queries, n, cursor), apKey, until, fetch, { pending, setPending: (p) => setState(db, "apify:pending", p) });
        await addUsed(db, "apify", r.used ?? r.requests);
        await setCursor(db, "apify", cursor + (r.done ?? 0));
        return { ...r, closable: false, oneShot: true };
      },
    });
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
    const combos = await client<ProfileCombo[]>`select seniority, fields, locations from profile`;
    const closable = new Set<string>();
    const kept: RawJob[] = [];
    for (const src of sources(log, until, combos, db)) {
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
    let jobs: LeveledJob[] = [...byKey.values()];

    // 3) kariyer.net detayları: açıklaması/yapısal alanları henüz çekilmemiş ilanlar, seviyesi belirsiz olanlar önce, üst sınırla
    const kariyer = jobs.filter((j) => j.source === KARIYER_SOURCE);
    if (kariyer.length) {
      const have = new Set<string>();
      for (const part of chunks(kariyer.map((j) => j.externalId), 1000)) {
        const rows = await client<{ external_id: string }[]>`select external_id from job where source = ${KARIYER_SOURCE} and (description is not null or detail_fetched_at is not null) and external_id in ${client(part)}`;
        for (const r of rows) have.add(r.external_id);
      }
      const unknownFirst = (j: LeveledJob) => (prepareJob(j).seniority === "unknown" ? 0 : 1);
      const need = kariyer
        .filter((j) => !have.has(j.externalId))
        .sort((a, b) => unknownFirst(a) - unknownFirst(b)) // kararlı: aynı öncelikte arama sırası korunur
        .slice(0, limited ? DETAIL_CAP_DEADLINE : DETAIL_CAP);
      const detailUntil = limited ? until - LIVENESS_RESERVE_MS : Infinity;
      let ok = 0;
      let misses = 0;
      for (const j of need) {
        if (Date.now() >= detailUntil) {
          log("kariyer.net detay: süre doldu, açıklama çekme durduruldu");
          break;
        }
        try {
          const det = await fetchKariyerDetail(j.externalId);
          // "" = denendi, yok (tekrar çekilmez).
          j.description = det.description ?? "";
          j.levelRaw = det.levelRaw;
          j.experienceMin = det.experienceMin;
          j.experienceMax = det.experienceMax;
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
        senioritySource: p.senioritySource,
        seniorityConfidence: p.seniorityConfidence,
        levelRaw: p.levelRaw,
        experienceMin: p.experienceMin,
        experienceMax: p.experienceMax,
        detailFetchedAt: p.source === KARIYER_SOURCE && p.description != null ? startedAt : null,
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
            // Açıklama gelmediyse eskisi ve ondan (ve detay alanlarından) türeyen seviye/alan korunur.
            description: sql`coalesce(excluded.description, ${job.description})`,
            seniority: keepAi(job.seniority, "seniority"),
            senioritySource: keepAi(job.senioritySource, "seniority_source"),
            seniorityConfidence: keepAi(job.seniorityConfidence, "seniority_confidence"),
            levelRaw: keepOld(job.levelRaw, "level_raw"),
            experienceMin: keepOld(job.experienceMin, "experience_min"),
            experienceMax: keepOld(job.experienceMax, "experience_max"),
            detailFetchedAt: keepOld(job.detailFetchedAt, "detail_fetched_at"),
            fields: keepOld(job.fields, "fields"),
            lastSeenAt: sql`excluded.last_seen_at`,
            closedAt: sql`null`,
          },
        })
        .returning({ source: job.source, inserted: sql<boolean>`(xmax = 0)` });
      for (const r of res) stat(r.source)[r.inserted ? "inserted" : "updated"]++;
    }

    // 6) Kapat: yalnızca tam tamamlanan kaynaklarda, STALE_DAYS gündür görülmeyenler
    for (const r of RETIRED_SOURCES) closable.add(r);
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

    // 8) Canlılık denetimi: açık ilanların yayında olup olmadığı (kaynak API'leri); bütçeli, süreli koşuda kalan süreyle sınırlı.
    // shortcut: COLLECT_FIXTURES'ta atlanır (ağ yok).
    if (process.env.COLLECT_FIXTURES !== "1" && Date.now() < until) {
      const live = await checkLiveness(db, until, { cap: limited ? LIVENESS_CAP_DEADLINE : LIVENESS_CAP });
      for (const [src, n] of Object.entries(live.bySource)) stat(src).closed += n;
      log(`canlılık: ${live.checked} ilan denetlendi, ${live.closed.length} kapalı çıktı`);
    }

    // 9) Yapay zekâ ile kalan belirsiz seviyeler (son çare; günlük sınırlı, kalan süreyle sınırlı). Hata taramayı bozmaz.
    // shortcut: COLLECT_FIXTURES'ta atlanır (ağ yok).
    if (process.env.COLLECT_FIXTURES !== "1")
      try {
        await runSeniorityAI(db, { until: limited ? t0 + opts.deadlineMs! - 10_000 : undefined, log });
      } catch (e) {
        log(`yapay zekâ seviye HATA: ${(e as Error).message}`);
      }

    // 10) İlan analizi: önce tüm açık ilanlara kural analizi (ucuz, ağsız: COLLECT_FIXTURES'ta da çalışır), sonra günlük sınırla yapay zekâ (profile uyanlara öncelik). Süre kısaysa YZ atlanır. Hata taramayı bozmaz.
    try {
      await runJobAnalysis(db, { until: limited ? t0 + opts.deadlineMs! - 10_000 : undefined, ai: process.env.COLLECT_FIXTURES !== "1", log });
    } catch (e) {
      log(`ilan analizi HATA: ${(e as Error).message}`);
    }

    // 11) Kayıtlı puanlar: profili olan her kullanıcı için yeniden hesaplanır (lib/score-store). Süre kısaysa kalanlar atlanır; sayfalar tembel ensureFresh ile tamamlar. Hata taramayı bozmaz.
    try {
      const r = await recomputeAll(limited ? t0 + opts.deadlineMs! - 10_000 : Infinity);
      log(`puanlar: ${r.done} kullanıcı hesaplandı${r.skipped ? `, ${r.skipped} atlandı (süre; sayfa açılınca hesaplanır)` : ""}`);
    } catch (e) {
      log(`puan hesabı HATA: ${(e as Error).message}`);
    }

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
      // Kilit işlemi tarama boyunca boşta kalır; sunucunun boşta-işlem zaman aşımı (Neon) bağlantıyı kesmesin.
      await tx`set local idle_in_transaction_session_timeout = 0`;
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
