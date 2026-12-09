// S5: kurallarla çözülemeyen ("unknown") ilan seviyesi için son çare: OpenAI uyumlu model (lib/ai.ts). Kaynak 'ai'.
// Günlük sınır (AI_SENIORITY_DAILY) ve 30 günlük önbellek job.seniority_ai_at ile DB'de sayılır; belirsiz kalan ilan ayda en çok bir kez sorulur.
import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { aiAvailable, aiChat } from "./ai";
import { expandedFieldsSql } from "./profession-sql";
import type { SkillChat } from "./ai/skill";
import { BATCH, chunk, classifyJobs, type AiJob, type AiResult } from "./ai/skills/seniority";

export { BATCH, DESC_MAX, TITLE_ONLY_MAX, chunk, validateResults, type AiJob, type AiResult } from "./ai/skills/seniority";

type Db = PostgresJsDatabase<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
export type Chat = (o: { system: string; user: string; json: true }) => Promise<unknown | null>;

export const MIN_CONFIDENCE = 0.7;
export const CACHE_DAYS = 30;
export const DEFAULT_DAILY = 300;
const BATCH_RESERVE_MS = 20_000; // bir istek (15 sn zaman aşımı) + yazma payı; süre bundan azsa yeni parti başlamaz

/** En çok BATCH ilan için tek istek (skill: lib/ai/skills/seniority). null = istek/ayrıştırma hatası (yeniden denenebilir); [] = geçerli ama sonuçsuz. */
export async function classifySeniorityAI(jobs: AiJob[], chat: Chat = aiChat as Chat): Promise<AiResult[] | null> {
  return classifyJobs(jobs, { chat: chat as SkillChat });
}

export const dailyCap = () => {
  const n = Number(process.env.AI_SENIORITY_DAILY);
  return Number.isFinite(n) && n >= 0 && process.env.AI_SENIORITY_DAILY ? Math.floor(n) : DEFAULT_DAILY;
};
export const utcDayStart = (now = Date.now()) => new Date(Math.floor(now / 86_400_000) * 86_400_000);
/** Bugün kalan hak: sınır - bugün sorulanlar; istenen limit varsa onunla da kısıtlı. */
export const budgetLeft = (cap: number, usedToday: number, limit = Infinity) => Math.max(0, Math.min(cap - usedToday, limit));

export type RunOpts = { until?: number; limit?: number; apply?: boolean; log?: (m: string) => void; chat?: Chat; force?: boolean };
export type RunResult = { asked: number; written: number; skipped?: string };

export async function runSeniorityAI(d: Db, o: RunOpts = {}): Promise<RunResult> {
  const log = o.log ?? (() => {});
  const apply = o.apply ?? true;
  if (!o.chat && !aiAvailable()) {
    log("yapay zekâ seviye: AI_BASE_URL yok, atlandı");
    return { asked: 0, written: 0, skipped: "ai-yok" };
  }
  const chat = o.chat ?? (aiChat as Chat);
  const since = utcDayStart();
  const [{ n }] = (await d.execute(sql`select count(*)::int as n from job where seniority_ai_at >= ${since.toISOString()}::timestamptz`)) as unknown as { n: number }[];
  const left = budgetLeft(dailyCap(), n, o.limit);
  if (!left) {
    log(`yapay zekâ seviye: günlük sınır dolu (${n}/${dailyCap()})`);
    return { asked: 0, written: 0, skipped: "sinir" };
  }
  // Açık, seviyesi belirsiz, kullanıcı/kural kaynaklı olmayan; açıklaması olan ya da kariyer.net (yalnız başlık). Profil alanlarıyla kesişenler, sonra yeni olanlar önce.
  // shortcut: aday listesi bir kerede (≤ günlük sınır) çekilir; kuyruk büyürse sayfalanır.
  const stale = new Date(Date.now() - CACHE_DAYS * 86_400_000);
  const rows = (await d.execute(sql`
    select id, title, description, company_name as "companyName" from job
    where closed_at is null and seniority = 'unknown'
      and (seniority_source is null or seniority_source not in ('user', 'field', 'years', 'title'))
      and (seniority_ai_at is null or seniority_ai_at < ${stale.toISOString()}::timestamptz)
      and (coalesce(description, '') <> '' or source = 'kariyer.net')
    order by (fields && coalesce((select array_agg(distinct f) from profile p, unnest(${expandedFieldsSql("p")}) f), '{}')) desc, first_seen_at desc
    limit ${left}`)) as unknown as AiJob[];
  let asked = 0;
  let written = 0;
  for (const batch of chunk([...rows], BATCH)) {
    if (o.until != null && Date.now() + BATCH_RESERVE_MS >= o.until) {
      log("yapay zekâ seviye: süre doldu, durduruldu");
      break;
    }
    const res = await classifySeniorityAI(batch, chat);
    if (!res) {
      log("yapay zekâ seviye: istek başarısız, durduruldu");
      break;
    }
    asked += batch.length;
    const hits = res.filter((r) => r.seniority !== "unknown" && r.confidence >= MIN_CONFIDENCE);
    for (const r of res) log(`  ${r.id} -> ${r.seniority} (${r.confidence}) ${r.reason}${hits.includes(r) ? "" : " [yazılmadı]"}`);
    if (!apply) continue;
    const ids = batch.map((j) => j.id);
    await d.execute(sql`update job set seniority_ai_at = now() where id in (${sql.join(ids.map((x) => sql`${x}`), sql`, `)})`);
    for (const r of hits) {
      // Koşullu güncelleme: bu arada kural/kullanıcı seviye verdiyse ezilmez.
      const u = (await d.execute(sql`update job set seniority = ${r.seniority}, seniority_source = 'ai', seniority_confidence = ${r.confidence}
        where id = ${r.id} and seniority = 'unknown' and (seniority_source is null or seniority_source not in ('user', 'field', 'years', 'title')) returning id`)) as unknown as unknown[];
      written += u.length;
    }
  }
  log(`yapay zekâ seviye: ${asked} ilan soruldu, ${written} seviye yazıldı${apply ? "" : " (deneme, yazılmadı)"}`);
  return { asked, written };
}
