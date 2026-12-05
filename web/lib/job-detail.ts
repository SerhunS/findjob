// Açıklaması eksik kariyer.net ilanını tamamlar: açıklama gelince seviye + alan yeniden hesaplanır, teknik değilse ilan kapatılır.
import { and, count, desc, eq, isNull } from "drizzle-orm";
import { db } from "../db";
import { job } from "../db/schema";
import { fetchKariyerDetail, kariyerDetailDelay, KARIYER_SOURCE } from "../collect/kariyer";
import { keepJob } from "../collect/prepare";
import { detectFields } from "./fields";
import { detectSeniority } from "./seniority";

type Db = typeof db;
export const DETAIL_TIMEOUT_MS = 8_000;

/** Açıklamadan türeyen alanlar. Boş açıklama "denendi, yok" demektir ("" saklanır; tekrar çekilmez). */
export function fromDescription(title: string, description: string | null) {
  const d = description ?? "";
  return { description: d, seniority: detectSeniority(title, d), fields: detectFields(title, d), keep: keepJob({ title, description: d }) };
}

async function applyDescription(d: Db, row: { id: string; title: string }, description: string | null) {
  const { keep, ...set } = fromDescription(row.title, description);
  await d.update(job).set(keep ? set : { ...set, closedAt: new Date() }).where(eq(job.id, row.id));
}

/** İlan detay sayfası çağırır: kariyer.net ilanında açıklama yoksa 8 sn içinde çekmeyi dener; hata sessizce yutulur. */
export async function ensureDescription(jobId: string): Promise<void> {
  const [row] = await db.select({ id: job.id, title: job.title, source: job.source, externalId: job.externalId, description: job.description }).from(job).where(eq(job.id, jobId));
  if (!row || row.source !== KARIYER_SOURCE || row.description !== null) return;
  try {
    await applyDescription(db, row, await fetchKariyerDetail(row.externalId, DETAIL_TIMEOUT_MS));
  } catch {
    /* ağ/HTTP hatası: açıklamasız göster, sonraki ziyarette yeniden dener */
  }
}

const missing = () => and(eq(job.source, KARIYER_SOURCE), isNull(job.description), isNull(job.closedAt));
export const countMissingDescriptions = async (d: Db = db) => (await d.select({ n: count() }).from(job).where(missing()))[0].n;

/** Admin "Açıklamaları tamamla": `until`'e kadar eksik açıklamaları çeker; üst üste 5 hatada durur. */
export async function fillDescriptions(d: Db, until: number, fetchDetail = fetchKariyerDetail, delay = kariyerDetailDelay) {
  const rows = await d.select({ id: job.id, title: job.title, externalId: job.externalId }).from(job).where(missing()).orderBy(desc(job.firstSeenAt)).limit(2000);
  let filled = 0;
  let misses = 0;
  for (const r of rows) {
    if (Date.now() >= until || misses >= 5) break;
    try {
      await applyDescription(d, r, await fetchDetail(r.externalId));
      filled++;
      misses = 0;
    } catch {
      misses++;
    }
    await delay();
  }
  return { filled, remaining: await countMissingDescriptions(d) };
}
