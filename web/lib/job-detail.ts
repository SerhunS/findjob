// Açıklaması eksik kariyer.net ilanını tamamlar: detay gelince açıklama + yapısal seviye alanları kaydedilir,
// seviye + alan yeniden hesaplanır, teknik değilse ya da ilan kaldırılmışsa kapatılır.
import { and, count, desc, eq, isNull, or, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { db } from "../db";
import { job } from "../db/schema";
import { fetchKariyerDetail, kariyerDetailDelay, KARIYER_SOURCE, type KariyerDetail } from "../collect/kariyer";
import { keepJob } from "../collect/prepare";
import { detectFields } from "./fields";
import { resolveSeniority } from "./seniority";

type Db = PostgresJsDatabase<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
export const DETAIL_TIMEOUT_MS = 8_000;

/** Açıklamadan (+ yapısal alanlardan) türeyen alanlar. Boş açıklama "denendi, yok" demektir ("" saklanır; tekrar çekilmez). */
export function fromDescription(title: string, description: string | null, hints: Partial<Pick<KariyerDetail, "levelRaw" | "experienceMin" | "experienceMax">> = {}) {
  const d = description ?? "";
  const r = resolveSeniority(title, d, hints);
  return {
    description: d,
    seniority: r.seniority,
    senioritySource: r.source,
    seniorityConfidence: r.confidence,
    levelRaw: hints.levelRaw ?? null,
    experienceMin: hints.experienceMin ?? null,
    experienceMax: hints.experienceMax ?? null,
    fields: detectFields(title, d),
    keep: keepJob({ title, description: d }),
  };
}

async function applyDetail(d: Db, row: { id: string; title: string }, detail: KariyerDetail) {
  const now = new Date();
  if (detail.closed) return void (await d.update(job).set({ closedAt: now, detailFetchedAt: now }).where(eq(job.id, row.id)));
  const { keep, ...set } = fromDescription(row.title, detail.description, detail);
  await d.update(job).set({ ...set, detailFetchedAt: now, ...(keep ? {} : { closedAt: now }) }).where(eq(job.id, row.id));
}

/** İlan detay sayfası çağırır: kariyer.net ilanında açıklama yoksa 8 sn içinde çekmeyi dener; hata sessizce yutulur. */
export async function ensureDescription(jobId: string): Promise<void> {
  const [row] = await db.select({ id: job.id, title: job.title, source: job.source, externalId: job.externalId, description: job.description }).from(job).where(eq(job.id, jobId));
  if (!row || row.source !== KARIYER_SOURCE || row.description !== null) return;
  try {
    await applyDetail(db, row, await fetchKariyerDetail(row.externalId, DETAIL_TIMEOUT_MS));
  } catch {
    /* ağ/HTTP hatası: açıklamasız göster, sonraki ziyarette yeniden dener */
  }
}

const missing = () => and(eq(job.source, KARIYER_SOURCE), isNull(job.description), isNull(job.closedAt));
// Backfill: açıklaması olsa da seviyesi hâlâ belirsiz olan ve detayı hiç çekilmemiş ilanlar da (yapısal alanlar için) sayılır.
const needsDetail = () => and(eq(job.source, KARIYER_SOURCE), isNull(job.closedAt), isNull(job.detailFetchedAt), or(isNull(job.description), eq(job.seniority, "unknown")));
export const countMissingDescriptions = async (d: Db = db) => (await d.select({ n: count() }).from(job).where(missing()))[0].n;
export const countNeedsDetail = async (d: Db = db) => (await d.select({ n: count() }).from(job).where(needsDetail()))[0].n;

export type FillOpts = { all?: boolean; limit?: number; log?: (m: string) => void };

/**
 * Admin "Açıklamaları tamamla" ve CLI backfill: `until`'e kadar eksik ilanları çeker; üst üste 5 hatada durur.
 * Seviyesi belirsiz olanlar önce gelir (seviye çözmenin asıl amacı). `all`: açıklaması olup seviyesi belirsiz kalanlar da dahil.
 */
export async function fillDescriptions(d: Db, until: number, fetchDetail = fetchKariyerDetail, delay = kariyerDetailDelay, o: FillOpts = {}) {
  const where = o.all ? needsDetail() : missing();
  const rows = await d
    .select({ id: job.id, title: job.title, externalId: job.externalId })
    .from(job)
    .where(where)
    .orderBy(desc(sql`${job.seniority} = 'unknown'`), desc(job.firstSeenAt))
    .limit(o.limit ?? 2000);
  let filled = 0;
  let misses = 0;
  for (const r of rows) {
    if (Date.now() >= until || misses >= 5) break;
    try {
      await applyDetail(d, r, await fetchDetail(r.externalId));
      filled++;
      misses = 0;
      if (o.log && filled % 50 === 0) o.log(`${filled} ilan işlendi`);
    } catch {
      misses++;
    }
    await delay();
  }
  return { filled, remaining: await (o.all ? countNeedsDetail : countMissingDescriptions)(d) };
}
