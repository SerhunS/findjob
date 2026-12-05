// Apify LinkedIn ilan kazıyıcısı (APIFY_TOKEN yoksa çağrılmaz). Aylık kredi Apify tarafında sınırlı: 402/429'da durulur.
import { htmlToText, type RawJob } from "./normalize";
import type { ApiResult } from "./jsearch";

export const APIFY_SOURCE = "linkedin:apify";
export const APIFY_MAX_RUNS = 2;
export const APIFY_ITEMS = 50;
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
    const d = new Date(pick(it, ["postedAt", "publishedAt", "listedAt", "postedDate"]));
    out.push({
      source: APIFY_SOURCE,
      externalId: id,
      url: url.split("?")[0],
      title,
      companyName: pick(it, ["companyName", "company"]) || null,
      location: pick(it, ["location", "jobLocation"]) || null,
      country: null,
      remote: null,
      description: htmlToText(pick(it, ["descriptionText", "descriptionHtml", "description"])),
      postedAt: Number.isNaN(d.getTime()) ? null : d,
    });
  }
  return out;
}

export async function fetchApify(queries: string[], token: string, until = Infinity, fetchImpl: typeof fetch = fetch): Promise<ApiResult> {
  const actor = process.env.APIFY_LINKEDIN_ACTOR || DEFAULT_ACTOR;
  const jobs: RawJob[] = [];
  let requests = 0;
  for (const q of queries.slice(0, APIFY_MAX_RUNS)) {
    if (until - Date.now() < 100_000) return { jobs, requests, error: "süre yetmedi" };
    requests++;
    const keywords = q.replace(/\s*Türkiye$/, "");
    const res = await fetchImpl(`https://api.apify.com/v2/acts/${actor}/run-sync-get-dataset-items?timeout=90&format=json`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      // Aktörlere göre girdi adı değişir: arama adresi (urls) ve düz alanlar (title/location) birlikte gönderilir.
      body: JSON.stringify({
        urls: [`https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(keywords)}&location=Turkey`],
        title: keywords,
        location: "Turkey",
        count: APIFY_ITEMS,
        rows: APIFY_ITEMS,
        limit: APIFY_ITEMS,
      }),
      signal: AbortSignal.timeout(100_000),
    }).catch((e: Error) => e);
    if (res instanceof Error) return { jobs, requests, error: `apify ağ hatası: ${res.message}` };
    if (!res.ok) return { jobs, requests, error: `apify ${res.status}${res.status === 402 || res.status === 429 ? " (aylık kredi/limit dolmuş)" : ""}` };
    jobs.push(...parseApify(await res.json().catch(() => null)).slice(0, APIFY_ITEMS));
  }
  return { jobs, requests };
}
