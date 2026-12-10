// Apify LinkedIn ilan kazıyıcısı (APIFY_TOKEN yoksa çağrılmaz). Aylık kredi Apify tarafında sınırlı: 402/429'da durulur.
import { countryOf, htmlToText, type RawJob } from "./normalize";
import { excerpt, type ApiResult } from "./jsearch";

export const APIFY_SOURCE = "linkedin:apify";
export const APIFY_MAX_RUNS = 3; // bir geceki sert üst sınır; asıl pay kota bölüşümünden gelir
const START_MIN_MS = 20_000; // yeni koşu başlatmak için kalması gereken en az süre
const PENDING_MAX_MS = 6 * 3_600_000; // bu kadar eski bekleyen koşu bırakılır
// Koşu başına ilan (9 Ara kararı: 50 → 100). Ücretsiz kredi ~5 $/ay; APIFY_ITEMS ile ayarlanır.
export const APIFY_ITEMS = Math.max(10, Math.min(500, Number(process.env.APIFY_ITEMS) || 100));
const DEFAULT_ACTOR = "curious_coder~linkedin-jobs-scraper";

type Item = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const pick = (it: Item, keys: string[]) => keys.map((k) => str(it[k])).find(Boolean) ?? "";

// shortcut: çıktı şeması aktöre göre değişir; yaygın alan adları denenir (curious_coder, bebity...). Gerçek anahtarla bir koşu görülünce daraltılmalı.
export function parseApify(json: unknown): RawJob[] {
  const out: RawJob[] = [];
  for (const it of Array.isArray(json) ? (json as Item[]) : []) {
    const url = pick(it, ["link", "jobUrl", "url", "applyUrl"]);
    const title = pick(it, ["title", "jobTitle"]);
    const id = pick(it, ["id", "jobId"]) || /\/(\d{6,})/.exec(url)?.[1] || "";
    if (!id || !title || !/^https?:\/\//i.test(url)) continue;
    const location = pick(it, ["location", "jobLocation"]) || null;
    const d = new Date(pick(it, ["postedAt", "publishedAt", "listedAt", "postedDate"]));
    out.push({
      source: APIFY_SOURCE,
      externalId: id,
      url: url.split("?")[0],
      title,
      companyName: pick(it, ["companyName", "company"]) || null,
      location,
      country: countryOf(location, null),
      remote: null,
      description: htmlToText(pick(it, ["descriptionText", "descriptionHtml", "description"])),
      postedAt: Number.isNaN(d.getTime()) ? null : d,
    });
  }
  return out;
}

/** Bekleyen (süre yetmeyip bırakılan) koşu: sonraki taramada veri kümesi alınır. */
export type ApifyPending = { runId: string; datasetId: string | null; startedAt: string };
export type ApifyOpts = { pending?: ApifyPending | null; setPending?: (p: ApifyPending | null) => Promise<void>; sleep?: (ms: number) => Promise<void>; pollMs?: number };

const TERMINAL_BAD = new Set(["FAILED", "ABORTED", "TIMED-OUT"]);
type Run = { id?: string; status?: string; defaultDatasetId?: string };

/**
 * Asenkron: aktör koşusunu başlatır, kalan süre içinde yoklar; süre yetmezse koşu kimliği saklanır (setPending)
 * ve sonraki taramada veri kümesi alınır. requests = başlatılan koşu (aylık krediye sayılır); done = başlatılan sorgu.
 */
export async function fetchApify(queries: string[], token: string, until = Infinity, fetchImpl: typeof fetch = fetch, o: ApifyOpts = {}): Promise<ApiResult> {
  const actor = process.env.APIFY_LINKEDIN_ACTOR || DEFAULT_ACTOR;
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const pollMs = o.pollMs ?? 5000;
  const save = o.setPending ?? (async () => {});
  const auth = { Authorization: `Bearer ${token}` };
  const jobs: RawJob[] = [];
  let requests = 0;
  let done = 0;
  const out = (error?: string): ApiResult => ({ jobs, requests, used: requests, done, ...(error ? { error } : {}) });
  const http = async (url: string, init?: RequestInit) => fetchImpl(url, { ...init, headers: { ...auth, ...init?.headers }, signal: AbortSignal.timeout(30_000) }).catch((e: Error) => e);
  const fail = async (what: string, r: Response) => `apify ${what} ${r.status}${r.status === 402 || r.status === 429 ? " (aylık kredi/limit dolmuş)" : ""}: ${await excerpt(r, token)}`;

  const items = async (datasetId: string) => {
    const r = await http(`https://api.apify.com/v2/datasets/${datasetId}/items?format=json&clean=1&limit=${APIFY_ITEMS}`);
    if (r instanceof Error || !r.ok) return null;
    return parseApify(await r.json().catch(() => null)).slice(0, APIFY_ITEMS);
  };
  /** Koşu bitene kadar yoklar; "ok" (veri kümesi kimliği) | "bad" | "wait" (süre bitti). */
  const wait = async (run: Run, runId: string): Promise<{ s: "ok"; ds: string } | { s: "bad"; status: string } | { s: "wait"; ds: string | null }> => {
    let cur = run;
    for (;;) {
      if (cur.status === "SUCCEEDED" && cur.defaultDatasetId) return { s: "ok", ds: cur.defaultDatasetId };
      if (cur.status && TERMINAL_BAD.has(cur.status)) return { s: "bad", status: cur.status };
      if (Date.now() + pollMs >= until) return { s: "wait", ds: cur.defaultDatasetId ?? null };
      await sleep(pollMs);
      const r = await http(`https://api.apify.com/v2/actor-runs/${runId}`);
      if (r instanceof Error || !r.ok) return { s: "wait", ds: cur.defaultDatasetId ?? null };
      cur = ((await r.json().catch(() => null)) as { data?: Run } | null)?.data ?? cur;
    }
  };

  // 1) Önceki taramadan kalan koşu
  const p = o.pending;
  if (p) {
    const r = await http(`https://api.apify.com/v2/actor-runs/${p.runId}`);
    const run = r instanceof Error || !r.ok ? null : (((await r.json().catch(() => null)) as { data?: Run } | null)?.data ?? null);
    if (run?.status === "SUCCEEDED" && (run.defaultDatasetId ?? p.datasetId)) {
      const got = await items((run.defaultDatasetId ?? p.datasetId)!);
      if (got) {
        jobs.push(...got);
        await save(null);
      } else return out("apify bekleyen koşunun verisi alınamadı, sonra denenecek");
    } else if (run && !TERMINAL_BAD.has(run.status ?? "") && Date.now() - Date.parse(p.startedAt) < PENDING_MAX_MS) {
      return out("apify önceki koşu hâlâ sürüyor; sonraki taramada alınacak"); // çifte kredi harcanmaz
    } else await save(null); // başarısız/kayıp/çok eski: bırak
  }

  // 2) Yeni koşular
  for (const q of queries.slice(0, APIFY_MAX_RUNS)) {
    if (until - Date.now() < START_MIN_MS) return out("süre yetmedi");
    const keywords = q.replace(/\s*Türkiye$/, "");
    const r = await http(`https://api.apify.com/v2/acts/${actor}/runs?timeout=600`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // Aktörlere göre girdi adı değişir: arama adresi (urls) ve düz alanlar (title/location) birlikte gönderilir.
      body: JSON.stringify({
        urls: [`https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(keywords)}&location=Turkey`],
        title: keywords,
        location: "Turkey",
        count: APIFY_ITEMS,
        rows: APIFY_ITEMS,
        limit: APIFY_ITEMS,
      }),
    });
    requests++;
    done++;
    if (r instanceof Error) return out(`apify ağ hatası: ${r.message}`);
    if (!r.ok) return out(await fail("başlatma", r));
    const run = ((await r.json().catch(() => null)) as { data?: Run } | null)?.data;
    if (!run?.id) return out("apify başlatma yanıtında koşu kimliği yok");
    const w = await wait(run, run.id);
    if (w.s === "bad") return out(`apify koşu ${w.status}`);
    if (w.s === "wait") {
      await save({ runId: run.id, datasetId: w.ds, startedAt: new Date().toISOString() });
      return out("apify koşu süre içinde bitmedi; sonraki taramada alınacak");
    }
    const got = await items(w.ds);
    if (!got) return out("apify veri kümesi alınamadı");
    jobs.push(...got);
  }
  return out();
}
