// Önceden hesaplanmış puanlar (user_job_score): sayfalar puanı tablodan okur, istek başına hazırlık/BM25 yapılmaz.
// Küme = /ilanlar "Tümü" sekmesinin profil varsayılanlarıyla süzgeci (açık, küme temsilcisi, profil seviye/alan/konum), SCORE_CAP'siz.
import { createHash } from "node:crypto";
import { and, eq, inArray, notInArray, sql } from "drizzle-orm";
import { db } from "../db";
import { company, fact, job, profile, userJobScore, userScoreState } from "../db/schema";
import { DESC_CAP } from "./job-analysis";
import { loadAnalyses } from "./job-analysis-db";
import { getProfileDefaults, jobConditions, jobOrder, parseJobParams } from "./job-query";
import { applyTextScores, prepareJob, scoreJob, type JobCtx, type MatchResult, type ProfileCtx, type ScoreJob } from "./score";
import { getScoreProfile, loadWeights } from "./score-data";

/** Puan formülü ya da küme kuralı değişince artırılır: input_hash değişir, herkesin puanı bir sonraki sayfa yüklemesinde yeniden hesaplanır. */
// 2: meslek modeli (profile.profession; meslek dışı ilanlar kümeden çıktı, girdi özetine meslek girdi).
// 3: puan yüzde; "Beceri ve istekler" bileşeni ilanın her isteğini (job_analysis) profile göre değerlendirir; sonuçta güven alanı.
export const SCORE_VERSION = 3;
const BATCH = 500; // açıklama okuma ve yazma kümesi
const DESC_CHARS = DESC_CAP; // puan için ilan açıklaması üst sınırı (analiz ve canlı puanla aynı: BM25 belgesi ve içerik özeti aynı metinden)

/**
 * Tek değiştirilebilir puanlama adımı: hazırlanmış ilanlar -> ortak BM25 -> puan (girdi sırasıyla; kesin elenen null).
 * Formül değişikliği burada yapılır (ve SCORE_VERSION artırılır).
 */
export type ScoreSetFn = (p: ProfileCtx, ctxs: JobCtx[]) => (MatchResult | null)[];
export const scoreSet: ScoreSetFn = (p, ctxs) => {
  applyTextScores(p, ctxs);
  return ctxs.map((c) => scoreJob(p, c));
};

/** Girdi özeti: bu değerlerden biri değişince puanlar eskir. Saf; testte doğrudan denenir. */
export function hashInputs(x: { profile: unknown; facts: { id: string; updatedAt: Date }[]; weights: unknown }, version = SCORE_VERSION): string {
  const facts = [...x.facts].sort((a, b) => a.id.localeCompare(b.id)).map((f) => [f.id, f.updatedAt.getTime()]);
  return createHash("sha256").update(JSON.stringify([version, x.profile, facts, x.weights])).digest("hex").slice(0, 32);
}

/** null = profil yok. */
export async function inputHash(userId: string): Promise<string | null> {
  const [[p], facts, weights] = await Promise.all([
    db.select({ seniority: profile.seniority, profession: profile.profession, fields: profile.fields, locations: profile.locations, remoteOk: profile.remoteOk, languages: profile.languages }).from(profile).where(eq(profile.userId, userId)),
    db.select({ id: fact.id, updatedAt: fact.updatedAt }).from(fact).where(eq(fact.userId, userId)),
    loadWeights(userId),
  ]);
  return p ? hashInputs({ profile: p, facts, weights }) : null;
}

/** İlan kümesi damgası: açık ilan sayısı + en yeni ilk görülme + son görülme (tarama her koşuda günceller) + en yeni kapanış + en yeni analiz yazımı (yapay zekâ yükseltmesi istekleri değiştirir); yeni/kapanan/yeniden analiz edilen ilan puanları eskitir. */
async function jobStamp(): Promise<string> {
  const [r] = await db.execute<{ s: string }>(sql`select concat_ws('|', count(*) filter (where closed_at is null), max(first_seen_at), max(last_seen_at), max(closed_at), (select max(greatest(created_at, ai_at)) from job_analysis)) as s from job`);
  return r.s;
}

/** Kayıtlı puana istek satırları yazılmaz (boyut): rapor ve firma dökümü bunları canlı hesaplar. */
const stripLines = (r: MatchResult | null | undefined) => (r ? { ...r, requirements: undefined } : null);

export type ComputeResult = { count: number; ms: number };

/** Kullanıcının tüm puanlarını yeniden hesaplar ve tabloya yazar (kümede olmayan eski satırlar silinir). Profil yoksa null. */
export async function computeUserScores(userId: string, opts: { now?: Date; score?: ScoreSetFn } = {}): Promise<ComputeResult | null> {
  const t0 = Date.now();
  const now = opts.now ?? new Date();
  const hash = await inputHash(userId); // veriden ÖNCE: okuma sırasında değişirse bir sonraki yükleme yeniden hesaplar
  const stamp = await jobStamp();
  const [sp, defaults] = await Promise.all([getScoreProfile(userId), getProfileDefaults(userId)]);
  if (!hash || !sp || !defaults) return null;
  const f = parseJobParams({ sekme: "tumu" }, defaults);
  const ids = (await db.select({ id: job.id }).from(job).where(and(...jobConditions(f, now, true))).orderBy(...jobOrder(f.tab))).map((r) => r.id);

  const ctxs: JobCtx[] = [];
  for (let i = 0; i < ids.length; i += BATCH) {
    const rows = await db
      .select({ id: job.id, title: job.title, fields: job.fields, seniority: job.seniority, remote: job.remote, description: sql<string | null>`left(${job.description}, ${DESC_CHARS})`, postedAt: job.postedAt, firstSeenAt: job.firstSeenAt, source: job.source, verifiedAt: job.verifiedAt, coVerified: company.verifiedAt })
      .from(job)
      .leftJoin(company, eq(company.id, job.companyId))
      .where(inArray(job.id, ids.slice(i, i + BATCH)));
    const at = new Map(rows.map((r) => [r.id, r]));
    const analyses = await loadAnalyses(db, rows.map((r) => r.id));
    for (const id of ids.slice(i, i + BATCH)) {
      const r = at.get(id);
      if (r) ctxs.push(prepareJob(toScoreJob(r), now, analyses.get(id)));
    }
  }
  const results = (opts.score ?? scoreSet)(sp, ctxs);

  await db.transaction(async (tx) => {
    if (ctxs.length) await tx.delete(userJobScore).where(and(eq(userJobScore.userId, userId), notInArray(userJobScore.jobId, ctxs.map((c) => c.id!))));
    else await tx.delete(userJobScore).where(eq(userJobScore.userId, userId));
    for (let i = 0; i < ctxs.length; i += BATCH) {
      const values = ctxs.slice(i, i + BATCH).map((c, k) => ({ userId, jobId: c.id!, score: results[i + k]?.total0to100 ?? null, result: stripLines(results[i + k]), computedAt: now }));
      await tx
        .insert(userJobScore)
        .values(values)
        .onConflictDoUpdate({ target: [userJobScore.userId, userJobScore.jobId], set: { score: sql`excluded.score`, result: sql`excluded.result`, computedAt: sql`excluded.computed_at` } });
    }
    await tx
      .insert(userScoreState)
      .values({ userId, inputHash: hash, jobStamp: stamp, computedAt: now, jobCount: ctxs.length })
      .onConflictDoUpdate({ target: userScoreState.userId, set: { inputHash: hash, jobStamp: stamp, computedAt: now, jobCount: ctxs.length } });
  });
  const ms = Date.now() - t0;
  console.info(`[score-store] ${userId}: ${ctxs.length} ilan puanlandı, ${ms} ms`);
  return { count: ctxs.length, ms };
}

const toScoreJob = (j: { id: string; title: string; description: string | null; fields: string[]; seniority: string; remote: boolean | null; postedAt: Date | null; firstSeenAt: Date; source: string; verifiedAt: Date | null; coVerified: Date | null }): ScoreJob => ({
  id: j.id,
  title: j.title,
  description: j.description,
  fields: j.fields,
  seniority: j.seniority,
  remote: j.remote,
  postedAt: j.postedAt,
  firstSeenAt: j.firstSeenAt,
  source: j.source,
  verified: !!(j.verifiedAt ?? j.coVerified),
});

/** Puanlar güncel mi? Değilse (durum yok, girdi ya da ilan kümesi değişti) eşzamanlı hesaplar. true = kullanıcının profili var (puanlar kullanılabilir). */
// shortcut: aynı kullanıcı için eşzamanlı iki yükleme ikisi de hesaplar (sonuç aynı, upsert çakışmaz); kilit yok.
export async function ensureFresh(userId: string, opts: { now?: Date } = {}): Promise<boolean> {
  const [hash, [state]] = await Promise.all([inputHash(userId), db.select().from(userScoreState).where(eq(userScoreState.userId, userId))]);
  if (!hash) return false;
  if (state && state.inputHash === hash && state.jobStamp === (await jobStamp())) return true;
  return !!(await computeUserScores(userId, opts));
}

/** Kullanıcının durumunu siler: bir sonraki sayfa yüklemesi yeniden hesaplar (girdi özeti zaten kendiliğinden fark eder; elle zorlamak için). */
export async function invalidateScores(userId: string): Promise<void> {
  await db.delete(userScoreState).where(eq(userScoreState.userId, userId));
}

/** Profili olan her kullanıcı için sırayla yeniden hesaplar (tarama sonu). Süre bitince kalanlar atlanır; sayfalar tembel ensureFresh ile tamamlar. */
export async function recomputeAll(until = Infinity, estimateMs = 0): Promise<{ done: number; skipped: number }> {
  const users = await db.select({ id: profile.userId }).from(profile);
  let done = 0;
  let last = estimateMs;
  for (const u of users) {
    if (Date.now() + last * 1.5 >= until) break;
    const r = await computeUserScores(u.id);
    if (r) last = Math.max(last, r.ms);
    done++;
  }
  return { done, skipped: users.length - done };
}
