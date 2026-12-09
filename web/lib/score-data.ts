// Puanın veritabanı tarafı: kullanıcının puan bağlamı (profil + gerçekler + ağırlıklar) ve ilan eşleşme raporu.
import { and, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { db } from "../db";
import { company, fact, job, profile, scoreWeights } from "../db/schema";
import { DESC_CAP } from "./job-analysis";
import { loadAnalysis } from "./job-analysis-db";
import { applyTextScores, buildProfileCtx, excludedReason, prepareJob, scoreJob, textOnlyCtx, type Components, type JobCtx, type MatchResult, type ProfileCtx } from "./score";
import { COMPONENT_KEYS, DEFAULT_WEIGHTS, parseWeights, type Weights } from "./score-weights";

/** Genel satır ('global') üstüne kullanıcıya özel satır (scope = kullanıcı kimliği) binmiş ağırlıklar. Tablo/satır yoksa varsayılan. */
export async function loadWeights(userId?: string): Promise<Weights> {
  const rows = await db.select({ scope: scoreWeights.scope, weights: scoreWeights.weights }).from(scoreWeights).where(inArray(scoreWeights.scope, userId ? ["global", userId] : ["global"]));
  const g = rows.find((r) => r.scope === "global");
  const u = userId ? rows.find((r) => r.scope === userId) : undefined;
  return parseWeights(u?.weights, parseWeights(g?.weights, DEFAULT_WEIGHTS));
}

/** Profil yoksa null (puan gösterilmez, sıralama tarihe düşer). */
export async function getScoreProfile(userId: string): Promise<ProfileCtx | null> {
  const [p] = await db.select().from(profile).where(eq(profile.userId, userId));
  if (!p) return null;
  const [facts, weights] = await Promise.all([db.select({ kind: fact.kind, data: fact.data }).from(fact).where(eq(fact.userId, userId)), loadWeights(userId)]);
  return buildProfileCtx(p, facts, weights);
}

export const MATCH_TARGET = 75; // yüzde: rapordaki hedef çizgisi
// shortcut: BM25 normalleştirmesi için karşılaştırma kümesi en yeni açık REPORT_SET ilan; liste sayfasındaki küme süzgece göre değiştiğinden yalnız metin puanı (BM25) küçük farklar gösterebilir. Diğer bileşenler ve istekler kayıtlı puanla aynı yoldan hesaplanır.
const REPORT_SET = 400;

export type MatchReport = {
  /** Kesin elendiyse null; neden `excluded`te. */
  result: MatchResult | null;
  excluded: "closed" | "seniority" | null;
  percent: number | null;
  target: number;
  /** Bileşen başına en çok alınabilir puan (ağırlıklardan, toplam 100). */
  max: Components;
};

/** Rapor/CV puanı için ortak bağlam: profil, hedef ilan ve BM25 karşılaştırma kümesi (hedef kümenin ilk öğesi). Profil ya da ilan yoksa null. */
export async function loadReportCtx(userId: string, jobId: string, now = new Date()) {
  const [p, [row], stored] = await Promise.all([
    getScoreProfile(userId),
    db.select({ job, coVerified: company.verifiedAt }).from(job).leftJoin(company, eq(company.id, job.companyId)).where(eq(job.id, jobId)),
    loadAnalysis(db, jobId),
  ]);
  if (!p || !row) return null;
  const toJob = (j: typeof job.$inferSelect, coVerified: Date | null) => ({ id: j.id, title: j.title, description: j.description, fields: j.fields, seniority: j.seniority, remote: j.remote, postedAt: j.postedAt, firstSeenAt: j.firstSeenAt, closedAt: j.closedAt, source: j.source, verified: !!(j.verifiedAt ?? coVerified) });
  const target = prepareJob(toJob(row.job, row.coVerified), now, stored ?? undefined); // saklı analiz güncelse ondan, değilse kural analizi
  const others = await db
    .select({ id: job.id, title: job.title, fields: job.fields, seniority: job.seniority, remote: job.remote, description: sql<string | null>`left(${job.description}, ${DESC_CAP})` })
    .from(job)
    .where(and(isNull(job.closedAt), ne(job.id, jobId)))
    .orderBy(desc(sql`coalesce(${job.postedAt}, ${job.firstSeenAt})`))
    .limit(REPORT_SET);
  const set: JobCtx[] = [target, ...others.map((o) => textOnlyCtx(o, now))];
  applyTextScores(p, set);
  return { p, target, set, job: row.job };
}

/** İlan sayfası için eşleşme raporu. Profil ya da ilan yoksa null. */
export async function getMatchReport(userId: string, jobId: string, now = new Date()): Promise<MatchReport | null> {
  const c = await loadReportCtx(userId, jobId, now);
  if (!c) return null;
  const { p, target } = c;
  const result = scoreJob(p, target);
  const sum = COMPONENT_KEYS.reduce((a, k) => a + p.weights[k], 0);
  const max = Object.fromEntries(COMPONENT_KEYS.map((k) => [k, Math.round((p.weights[k] * 1000) / sum) / 10])) as Components;
  return { result, excluded: excludedReason(p, target), percent: result ? Math.round(result.total0to100) : null, target: MATCH_TARGET, max };
}
