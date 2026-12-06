// Gece canlılık denetimi: açık ilanlar hâlâ yayında mı? Kaynak başına bütçeli; ilan kapalıysa closed_at yazılır.
// ATS: herkese açık API (404/410 = kapalı). kariyer.net: detay 404 / "yayından kaldırıldı". JSearch/LinkedIn: ilan başına uç yok, last_seen_at yaşına bakılır.
import { and, asc, eq, inArray, isNull, notLike, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { job } from "../db/schema";
import { fetchKariyerDetail, KARIYER_SOURCE } from "../collect/kariyer";

// shortcut: şema tipi gevşek (run.ts şemasız drizzle açar); yalnızca sorgu oluşturucu kullanılır.
type Db = PostgresJsDatabase<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
export type Live = "open" | "closed" | "unknown";
export type LiveFetch = (url: string) => Promise<{ status: number; text: string }>;

// shortcut: JSearch/Apify dönüşümlü sorgular; ilan 14 gündür hiç görülmediyse kapalı sayılır (eşik gözle seçildi, yanlış kapanış görünür "İlan kapandı" olur ve sonraki taramada yeniden açılır).
export const LAST_SEEN_DAYS = 14;
export const ONE_SHOT_SOURCES = ["jsearch", "linkedin"];
const CHECKED = ["greenhouse", "lever", "ashby", KARIYER_SOURCE, ...ONE_SHOT_SOURCES];
const UA = "findjob-liveness/0.1 (+https://github.com/SerhunS/findjob)";

/** Tek ilan ucu (Greenhouse/Lever): 404/410 kapalı, 2xx açık, diğeri belirsiz. */
export const liveFromStatus = (status: number): Live => (status === 404 || status === 410 ? "closed" : status >= 200 && status < 300 ? "open" : "unknown");

/** Ashby'de tek ilan ucu yok: pano listesinde yoksa ya da isListed=false ise kapalı. */
export function liveFromAshby(status: number, body: string, externalId: string): Live {
  if (status < 200 || status >= 300) return "unknown";
  try {
    const jobs = (JSON.parse(body) as { jobs?: { id?: string; isListed?: boolean }[] }).jobs;
    if (!Array.isArray(jobs)) return "unknown";
    return jobs.some((x) => x.id === externalId && x.isListed !== false) ? "open" : "closed";
  } catch {
    return "unknown";
  }
}

/** JSearch/LinkedIn satırları: son görülme yaşı. */
export const liveFromLastSeen = (lastSeen: Date, now: Date, days = LAST_SEEN_DAYS): Live => (now.getTime() - lastSeen.getTime() > days * 86_400_000 ? "closed" : "open");

export function liveUrl(source: string, externalId: string): string | null {
  const [type, slug = ""] = source.split(":");
  const s = encodeURIComponent(slug);
  const id = encodeURIComponent(externalId);
  if (type === "greenhouse") return `https://boards-api.greenhouse.io/v1/boards/${s}/jobs/${id}`;
  if (type === "lever") return `https://api.lever.co/v0/postings/${s}/${id}`;
  if (type === "ashby") return `https://api.ashbyhq.com/posting-api/job-board/${s}`;
  return null;
}

const defaultFetch: LiveFetch = async (url) => {
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(8_000) });
  return { status: res.status, text: res.status === 404 ? "" : (await res.text()).slice(0, 2_000_000) };
};

export type LivenessOpts = { cap?: number; fetchUrl?: LiveFetch; fetchDetail?: typeof fetchKariyerDetail; delay?: () => Promise<void>; now?: Date };

/**
 * En uzun süredir denetlenmeyen `cap` açık ilanı denetler (live_checked_at sırası), `until`'de durur; üst üste 5 ağ hatasında durur.
 * Manuel eklenen ilanlar ve toplayıcının zaten tam listeyle kapattığı Remotive denetlenmez.
 */
export async function checkLiveness(d: Db, until: number, o: LivenessOpts = {}) {
  const { cap = 150, fetchUrl = defaultFetch, fetchDetail = fetchKariyerDetail, delay = () => new Promise<void>((r) => setTimeout(r, 400)), now = new Date() } = o;
  const rows = await d
    .select({ id: job.id, source: job.source, externalId: job.externalId, lastSeenAt: job.lastSeenAt })
    .from(job)
    .where(and(isNull(job.closedAt), notLike(job.source, "manual%"), inArray(sql<string>`split_part(${job.source}, ':', 1)`, CHECKED)))
    .orderBy(sql`${job.liveCheckedAt} asc nulls first`, asc(job.id))
    .limit(cap);
  // Ashby panosu zaten alındıysa istek yok; gecikme yalnız gerçek ağ isteğinden sonra.
  const boards = new Map<string, { status: number; text: string }>(); // Ashby: pano başına tek istek
  const out = { checked: 0, closed: [] as string[], bySource: {} as Record<string, number> };
  let misses = 0;
  for (const r of rows) {
    if (Date.now() >= until || misses >= 5) break;
    const type = r.source.split(":")[0];
    let live: Live = "unknown";
    let network = false;
    try {
      if (ONE_SHOT_SOURCES.includes(type)) live = liveFromLastSeen(r.lastSeenAt, now);
      else if (r.source === KARIYER_SOURCE) {
        network = true;
        live = (await fetchDetail(r.externalId)).closed ? "closed" : "open";
      } else if (type === "ashby") {
        let p = boards.get(r.source);
        if (!p) {
          network = true;
          boards.set(r.source, (p = await fetchUrl(liveUrl(r.source, r.externalId)!)));
        }
        live = liveFromAshby(p.status, p.text, r.externalId);
      } else {
        network = true;
        live = liveFromStatus((await fetchUrl(liveUrl(r.source, r.externalId)!)).status);
      }
      misses = 0;
    } catch {
      misses++;
    }
    out.checked++;
    await d.update(job).set({ liveCheckedAt: now, ...(live === "closed" ? { closedAt: now } : {}) }).where(eq(job.id, r.id));
    if (live === "closed") {
      out.closed.push(r.id);
      out.bySource[r.source] = (out.bySource[r.source] ?? 0) + 1;
    }
    if (network) await delay();
  }
  return out;
}
