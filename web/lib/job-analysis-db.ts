// İlan analizi: DB okuma/yazma ve gece akışı. Önce tüm açık ilanlara kural analizi (ucuz, sınırsız), sonra günlük sınırla yapay zekâ ile yükseltme.
// Sınır AI_ANALYSIS_DAILY (vars. 300), job_analysis.ai_at ile seviye kotası gibi sayılır. Sınır tüm adayları karşılamıyorsa YZ yalnız en az bir kullanıcının profiline uyan ilanlara harcanır (diğerleri kural analizinde kalır).
import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { aiAvailable, aiChat } from "./ai";
import type { SkillChat } from "./ai/skill";
import { analyseJob } from "./ai/skills/job-analysis";
import { ANALYSIS_VERSION, DESC_CAP, HASH_SQL, TRIVIAL_CHARS, rulesAnalysis, type AnalysisInput, type AnalysisSource, type RuleInputs, type StoredAnalysis } from "./job-analysis";
import { budgetLeft, utcDayStart } from "./seniority-ai";
import { FIELD_IDS } from "./taxonomy";

type Db = PostgresJsDatabase<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const rows = async <T>(d: Db, q: ReturnType<typeof sql>) => (await d.execute(q)) as unknown as T[];

export const DEFAULT_DAILY = 300;
export const RETRY_DAYS = 14; // başarısız/atlanan YZ denemesi bu kadar gün sonra yeniden denenir (içerik değişirse hemen)
const RULES_BATCH = 200;
const AI_CONCURRENCY = 3;
const AI_RESERVE_MS = 30_000; // bir istek (25 sn zaman aşımı) + yazma payı; süre bundan azsa yeni istek başlamaz

export const dailyCap = () => {
  const n = Number(process.env.AI_ANALYSIS_DAILY);
  return Number.isFinite(n) && n >= 0 && process.env.AI_ANALYSIS_DAILY ? Math.floor(n) : DEFAULT_DAILY;
};

export type LoadedAnalysis = { version: number; source: AnalysisSource; contentHash: string; data: StoredAnalysis };

/** İlan kimliklerine göre saklı analizler (birincil anahtar araması; tek sorgu). Analizi olmayan ilan haritada yoktur. Bayatlık denetlemez (gece yeniler). */
export async function loadAnalyses(d: Db, ids: string[]): Promise<Map<string, LoadedAnalysis>> {
  const out = new Map<string, LoadedAnalysis>();
  if (!ids.length) return out;
  const rs = await rows<{ job_id: string; version: number; source: AnalysisSource; content_hash: string; data: StoredAnalysis }>(
    d,
    sql`select job_id, version, source, content_hash, data from job_analysis where job_id in (${sql.join(ids.map((x) => sql`${x}`), sql`, `)})`,
  );
  for (const r of rs) out.set(r.job_id, { version: r.version, source: r.source, contentHash: r.content_hash, data: r.data });
  return out;
}

export async function loadAnalysis(d: Db, id: string): Promise<LoadedAnalysis | null> {
  return (await loadAnalyses(d, [id])).get(id) ?? null;
}

type Cand = AnalysisInput & { id: string; hash: string };
const candCols = sql`j.id, j.title, left(j.description, ${sql.raw(String(DESC_CAP))}) as description, j.source, j.company_name as company, ${sql.raw(HASH_SQL("j.title", "j.description"))} as hash`;
const STALE = sql`(a.job_id is null or a.version <> ${ANALYSIS_VERSION} or a.content_hash <> ${sql.raw(HASH_SQL("j.title", "j.description"))})`;

const upsertRules = async (d: Db, items: { id: string; hash: string; data: StoredAnalysis }[]) => {
  if (!items.length) return;
  const values = items.map((i) => sql`(${i.id}, ${ANALYSIS_VERSION}, 'rules', ${i.hash}, ${JSON.stringify(i.data)}::jsonb, now())`);
  await d.execute(sql`insert into job_analysis (job_id, version, source, content_hash, data, created_at) values ${sql.join(values, sql`, `)}
    on conflict (job_id) do update set version = excluded.version, source = 'rules', content_hash = excluded.content_hash, data = excluded.data, created_at = now()`);
};

export type RulesResult = { written: number; skipped?: string };
export type RunOpts = { until?: number; log?: (m: string) => void; limit?: number };

/** Açık ilanlardan analizi olmayan/bayat olanlara kural analizi yazar (YZ analizi de bayatsa kural ile değiştirilir). Sınırsız; yalnız süre (until) ve isteğe bağlı limit durdurur. */
export async function analyseRules(d: Db, o: RunOpts = {}): Promise<RulesResult> {
  const log = o.log ?? (() => {});
  let written = 0;
  const done = new Set<string>();
  for (;;) {
    if (o.until != null && Date.now() >= o.until) {
      log("ilan analizi (kural): süre doldu, durduruldu");
      break;
    }
    const left = Math.min(RULES_BATCH, (o.limit ?? Infinity) - written);
    if (left <= 0) break;
    const cands = await rows<Cand>(d, sql`select ${candCols} from job j left join job_analysis a on a.job_id = j.id where j.closed_at is null and ${STALE} order by j.first_seen_at desc limit ${left}`);
    const fresh = cands.filter((c) => !done.has(c.id));
    if (!fresh.length) break; // ilerleme yok (ör. analizi hep hata veren ilan): sonsuz döngüye girme
    const items: { id: string; hash: string; data: StoredAnalysis }[] = [];
    for (const c of fresh) {
      done.add(c.id);
      try {
        items.push({ id: c.id, hash: c.hash, data: rulesAnalysis(c) });
      } catch (e) {
        log(`ilan analizi (kural) HATA ${c.id}: ${(e as Error).message}`);
      }
    }
    await upsertRules(d, items);
    written += items.length;
    if (cands.length < left) break;
  }
  log(`ilan analizi (kural): ${written} ilan yazıldı`);
  return { written };
}

/** Profil filtresi (lib/job-query jobConditions): ilan seviyesi profil seviyelerinden biri ve ilan alanı profil alanlarıyla kesişiyor ("all_engineering" = 12 yazılım/BT alanı). */
const MATCHES = sql`exists (select 1 from profile p where j.seniority = any(p.seniority) and j.fields && (case when 'all_engineering' = any(p.fields) then array[${sql.join(FIELD_IDS.map((f) => sql`${f}`), sql`, `)}]::text[] else p.fields end))`;

export type AiResult = { asked: number; upgraded: number; failed: number; skipped?: string };
export type AiOpts = RunOpts & { chat?: SkillChat };

/** Kural analizindeki ilanları günlük sınır içinde yapay zekâ ile yükseltir. İstek hatasında (ağ/Groq) ilan işaretlenmez, art arda 3 hatada durur. */
export async function analyseAI(d: Db, o: AiOpts = {}): Promise<AiResult> {
  const log = o.log ?? (() => {});
  if (!o.chat && !aiAvailable()) {
    log("ilan analizi (YZ): AI_BASE_URL yok, atlandı");
    return { asked: 0, upgraded: 0, failed: 0, skipped: "ai-yok" };
  }
  const base = o.chat ?? (aiChat as SkillChat);
  const [{ n }] = await rows<{ n: number }>(d, sql`select count(*)::int as n from job_analysis where ai_at >= ${utcDayStart().toISOString()}::timestamptz`);
  const left = budgetLeft(dailyCap(), n, o.limit);
  if (!left) {
    log(`ilan analizi (YZ): günlük sınır dolu (${n}/${dailyCap()})`);
    return { asked: 0, upgraded: 0, failed: 0, skipped: "sinir" };
  }
  const eligible = sql`j.closed_at is null and a.source <> 'ai' and a.version = ${ANALYSIS_VERSION} and a.content_hash = ${sql.raw(HASH_SQL("j.title", "j.description"))}
    and length(coalesce(j.description, '')) >= ${TRIVIAL_CHARS}
    and (a.ai_at is null or a.ai_at < a.created_at or a.ai_at < now() - ${`${RETRY_DAYS} days`}::interval)`;
  const [{ total }] = await rows<{ total: number }>(d, sql`select count(*)::int as total from job_analysis a join job j on j.id = a.job_id where ${eligible}`);
  // Sınır hepsini karşılamıyorsa yalnız profile uyanlar; karşılıyorsa hepsi (uyanlar önce).
  const only = total > left ? sql`and ${MATCHES}` : sql``;
  // shortcut: kuyruk tek sorguda (≤ günlük sınır) çekilir; sınır büyürse sayfalanmalı.
  const queue = await rows<Cand & { rules: RuleInputs }>(
    d,
    sql`select ${candCols}, a.data->'rules' as rules from job_analysis a join job j on j.id = a.job_id
      where ${eligible} ${only}
      order by ${MATCHES} desc, coalesce(j.posted_at, j.first_seen_at) desc limit ${left}`,
  );
  let reqFailed = false;
  const chat: SkillChat = async (x) => {
    const r = await base(x);
    if (r == null) reqFailed = true;
    return r;
  };
  let next = 0;
  let asked = 0;
  let upgraded = 0;
  let failed = 0;
  let streak = 0;
  const worker = async () => {
    for (;;) {
      if (streak >= 3) return;
      if (o.until != null && Date.now() + AI_RESERVE_MS >= o.until) return;
      const c = queue[next++];
      if (!c) return;
      reqFailed = false;
      asked++;
      const r = await analyseJob(c, { chat });
      if (r.source === "ai" && r.output) {
        streak = 0;
        upgraded++;
        await d.execute(sql`update job_analysis set source = 'ai', data = ${JSON.stringify({ ...r.output, rules: c.rules })}::jsonb, ai_at = now() where job_id = ${c.id} and content_hash = ${c.hash}`);
        log(`  ${c.id} -> ai (${r.output.requirements.length} şart)`);
      } else {
        failed++;
        if (reqFailed) streak++; // istek hatası: işaretleme, sonra yeniden dene
        else {
          streak = 0;
          await d.execute(sql`update job_analysis set ai_at = now() where job_id = ${c.id} and content_hash = ${c.hash}`);
        }
        log(`  ${c.id} -> kural kaldı (${reqFailed ? "istek hatası" : "doğrulama"})`);
      }
    }
  };
  await Promise.all(Array.from({ length: AI_CONCURRENCY }, worker));
  if (streak >= 3) log("ilan analizi (YZ): art arda istek hatası, durduruldu");
  log(`ilan analizi (YZ): ${asked} ilan soruldu, ${upgraded} yükseltildi (kuyruk ${total}, hak ${left})`);
  return { asked, upgraded, failed };
}

export type RunAllOpts = AiOpts & { ai?: boolean };
/** Kural + (isteğe bağlı) YZ; hata tarama/betiği bozmaz (çağıran try/catch ile sarar). */
export async function runJobAnalysis(d: Db, o: RunAllOpts = {}): Promise<{ rules: RulesResult; ai?: AiResult }> {
  const rules = await analyseRules(d, o);
  if (!o.ai) return { rules };
  return { rules, ai: await analyseAI(d, o) };
}

export type AnalysisCounts = { ai: number; rules: number; missing: number };
/** Sağlık sayfası için: açık ilanlarda YZ / kural / eksik (analizsiz ya da bayat) sayıları. */
export async function analysisCounts(d: Db): Promise<AnalysisCounts> {
  const [r] = await rows<{ ai: number; rules: number; missing: number }>(
    d,
    sql`select count(*) filter (where a.job_id is not null and a.version = ${ANALYSIS_VERSION} and a.content_hash = ${sql.raw(HASH_SQL("j.title", "j.description"))} and a.source = 'ai')::int as ai,
        count(*) filter (where a.job_id is not null and a.version = ${ANALYSIS_VERSION} and a.content_hash = ${sql.raw(HASH_SQL("j.title", "j.description"))} and a.source = 'rules')::int as rules,
        count(*) filter (where ${STALE})::int as missing
      from job j left join job_analysis a on a.job_id = j.id where j.closed_at is null`,
  );
  return r;
}
