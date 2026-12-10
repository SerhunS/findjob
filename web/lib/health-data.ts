// Sağlık sayfasının veritabanı sorguları: hepsi SQL'de toplanır (satır çekilmez), 60 sn önbelleklenir.
import { sql } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { db } from "@/db";
import evalSummary from "./fixtures/eval-summary.json";
import { MAX_USERS } from "./constants";
import { istanbulDay } from "./ai-quota";
import { analysisCounts } from "./job-analysis-db";
import { STALE_DAYS, perSourceRuns, kindOf, type AccuracyRow, type EvalSummary, type HealthData, isCorrect } from "./health";

const rows = async <T>(q: ReturnType<typeof sql>) => (await db.execute(q)) as unknown as T[];
const n = (v: unknown) => Number(v ?? 0);
const API_SOURCE = /linkedin|jsearch|apify/i;
type Raw = Omit<HealthData, "now" | "accuracy">;

async function queryRaw(): Promise<Raw> {
  const open = sql`closed_at is null`;
  const [bySource, bySenSrc, [dup], [comp], runRows, [u], [uq], [infra], [cnt], cronRows] = await Promise.all([
    rows<Record<string, unknown>>(sql`select source, count(*) total,
        count(*) filter (where seniority = 'unknown') unknown_s,
        count(*) filter (where description is null or description = '') no_desc,
        count(*) filter (where cardinality(places) = 0 and cardinality(country_codes) = 0 and not all_turkey) no_loc,
        count(*) filter (where work_mode = 'remote') remote,
        count(*) filter (where work_mode = 'remote' and (tr_eligible is null or tr_eligible = 'unknown')) remote_unk,
        count(*) filter (where last_seen_at < now() - ${`${STALE_DAYS} days`}::interval) stale
      from job where ${open} group by source order by source`),
    rows<Record<string, unknown>>(sql`select coalesce(seniority_source, 'yok') src, count(*) total, count(*) filter (where seniority = 'unknown') unknown_s
      from job where ${open} group by 1 order by 1`),
    rows<Record<string, unknown>>(sql`select (select count(*) from (select cluster_id from job where ${open} and cluster_id is not null group by cluster_id having count(*) > 1) x) n,
        (select count(distinct coalesce(cluster_id, id)) from job where ${open}) uniq`),
    rows<Record<string, unknown>>(sql`select count(*) total, count(*) filter (where display_name is null) no_name from company`),
    rows<{ started_at: Date; summary: { sources?: { name: string; error?: string }[] } }>(sql`select started_at, summary from collect_run order by started_at desc limit 30`),
    rows<Record<string, unknown>>(sql`select
        (select count(*) from "user") users,
        (select count(*) from "user" x where not exists (select 1 from fact f where f.user_id = x.id)) no_facts,
        (select count(*) from "user" x where not exists (select 1 from fact f where f.user_id = x.id and f.kind = 'skill')) no_skills,
        (select count(*) from "user" x where not exists (select 1 from cv c where c.user_id = x.id)) no_cv,
        (select count(*) from document where created_at > now() - interval '7 days') docs7,
        (select coalesce(sum(ai_count), 0) from profile where ai_day = ${istanbulDay(new Date())}::date) ai_today`),
    rows<Record<string, unknown>>(sql`select count(*) total, count(*) filter (where verified_at is not null) verified from student_verification`),
    rows<Record<string, unknown>>(sql`select pg_database_size(current_database()) bytes`),
    rows<Record<string, unknown>>(sql`select (select count(*) from job) job, (select count(*) from job where closed_at is not null) closed,
        (select count(*) from company) company, (select count(*) from "user") users, (select count(*) from document) doc, (select count(*) from collect_run) runs`),
    rows<{ started_at: Date; finished_at: Date }>(sql`select started_at, finished_at from collect_run where trigger = 'cron' order by started_at desc limit 1`),
  ]);
  const analysis = await analysisCounts(db);
  const runs = perSourceRuns(runRows.map((r) => ({ startedAt: new Date(r.started_at), sources: r.summary?.sources ?? [] })));
  const latest = runRows[0];
  const cron = cronRows[0];
  return {
    jobs: {
      open: bySource.reduce((a, r) => a + n(r.total), 0),
      bySource: bySource.map((r) => ({ source: String(r.source), total: n(r.total), unknownSeniority: n(r.unknown_s), noDescription: n(r.no_desc), noLocation: n(r.no_loc), remote: n(r.remote), remoteTrUnknown: n(r.remote_unk), stale: n(r.stale) })),
      bySenioritySource: bySenSrc.map((r) => ({ source: String(r.src), total: n(r.total), unknown: n(r.unknown_s) })),
      duplicateClusters: n(dup.n),
      unique: n(dup.uniq),
      companiesTotal: n(comp.total),
      companiesNoDisplayName: n(comp.no_name),
      runs,
      analysis,
    },
    users: { count: n(u.users), limit: MAX_USERS, noFacts: n(u.no_facts), noSkills: n(u.no_skills), noCv: n(u.no_cv), docs7d: n(u.docs7), aiToday: n(u.ai_today), studentsTotal: n(uq.total), studentsVerified: n(uq.verified) },
    infra: {
      commit: process.env.VERCEL_GIT_COMMIT_SHA ?? null,
      dbBytes: n(infra.bytes),
      rows: { job: n(cnt.job), jobClosed: n(cnt.closed), company: n(cnt.company), user: n(cnt.users), document: n(cnt.doc), collectRun: n(cnt.runs) },
      cron: cron ? { at: new Date(cron.started_at), seconds: (new Date(cron.finished_at).getTime() - new Date(cron.started_at).getTime()) / 1000 } : null,
      lastRunAt: latest ? new Date(latest.started_at) : null,
      apiErrors: (latest?.summary?.sources ?? []).filter((s) => s.error && API_SOURCE.test(s.name)).map((s) => ({ source: s.name, error: s.error! })),
    },
  };
}

// Önbellek JSON'a çevirir; tarihler dizeye döner, burada geri çevrilir.
const D = (v: Date | string | null) => (v == null ? null : new Date(v));
function revive(r: Raw): Raw {
  return {
    ...r,
    jobs: { ...r.jobs, runs: r.jobs.runs.map((x) => ({ ...x, lastSuccessAt: D(x.lastSuccessAt), lastErrorAt: D(x.lastErrorAt) })) },
    infra: { ...r.infra, cron: r.infra.cron && { ...r.infra.cron, at: D(r.infra.cron.at)! }, lastRunAt: D(r.infra.lastRunAt) },
  };
}
const cached = unstable_cache(queryRaw, ["admin-saglik"], { revalidate: 60 });

export async function accuracyRows(): Promise<AccuracyRow[]> {
  const rs = await rows<{ kind: string; predicted: string; actual: string }>(sql`select kind, predicted, actual from seniority_label`);
  const m = new Map<string, AccuracyRow>();
  for (const r of rs) {
    const x = m.get(r.kind) ?? { kind: r.kind, labeled: 0, correct: 0 };
    x.labeled++;
    if (isCorrect(kindOf(r.kind), r.predicted, r.actual)) x.correct++;
    m.set(r.kind, x);
  }
  return [...m.values()].sort((a, b) => a.kind.localeCompare(b.kind));
}

export async function loadHealth(): Promise<HealthData> {
  // shortcut: e2e testleri her testte veritabanını sıfırladığı için testte önbellek kapalı (HEALTH_NO_CACHE=1).
  const raw = process.env.HEALTH_NO_CACHE === "1" ? await queryRaw() : await cached();
  const accuracy = { eval: evalSummary as EvalSummary, rows: await accuracyRows() };
  return { ...revive(raw), accuracy, now: new Date() };
}
