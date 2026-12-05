// JSearch (RapidAPI): LinkedIn/Indeed/Glassdoor ilanlarını toplar. RAPIDAPI_KEY yoksa hiç çağrılmaz.
// Ücretsiz plan ayda 200 istek: gecede en fazla JSEARCH_MAX_REQUESTS (6) sorgu.
import { htmlToText, type RawJob } from "./normalize";

export const JSEARCH_MAX_REQUESTS = 6;
const HOST = "jsearch.p.rapidapi.com";

type Item = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export function parseJSearch(json: unknown): RawJob[] {
  const data = (json as Item)?.data;
  const out: RawJob[] = [];
  for (const it of Array.isArray(data) ? (data as Item[]) : []) {
    const id = str(it.job_id);
    const title = str(it.job_title);
    const url = str(it.job_apply_link) || str(it.job_google_link);
    if (!id || !title || !/^https?:\/\//i.test(url)) continue;
    const pub = str(it.job_publisher).toLowerCase().replace(/[^a-z0-9]+/g, "") || "other";
    const d = new Date(str(it.job_posted_at_datetime_utc) || (typeof it.job_posted_at_timestamp === "number" ? it.job_posted_at_timestamp * 1000 : NaN));
    out.push({
      source: `jsearch:${pub}`,
      externalId: id,
      url,
      title,
      companyName: str(it.employer_name) || null,
      location: [str(it.job_city), str(it.job_state), str(it.job_country)].filter(Boolean).join(", ") || null,
      country: str(it.job_country) || null,
      remote: typeof it.job_is_remote === "boolean" ? it.job_is_remote : null,
      description: htmlToText(str(it.job_description)),
      postedAt: Number.isNaN(d.getTime()) ? null : d,
    });
  }
  return out;
}

export type ApiResult = { jobs: RawJob[]; requests: number; error?: string };

/** Sorguları sırayla çalıştırır; kota/yetki hatasında (401/403/429) durur, o ana kadarki ilanlar korunur. */
export async function fetchJSearch(queries: string[], key: string, until = Infinity, fetchImpl: typeof fetch = fetch): Promise<ApiResult> {
  const jobs: RawJob[] = [];
  let requests = 0;
  for (const q of queries.slice(0, JSEARCH_MAX_REQUESTS)) {
    if (Date.now() >= until) return { jobs, requests, error: "süre doldu" };
    requests++;
    const res = await fetchImpl(`https://${HOST}/search?${new URLSearchParams({ query: q, page: "1", num_pages: "1", country: "tr" })}`, {
      headers: { "X-RapidAPI-Key": key, "X-RapidAPI-Host": HOST },
      signal: AbortSignal.timeout(30_000),
    }).catch((e: Error) => e);
    if (res instanceof Error) return { jobs, requests, error: `jsearch ağ hatası: ${res.message}` };
    if (!res.ok) return { jobs, requests, error: `jsearch ${res.status}${res.status === 429 || res.status === 403 ? " (kota dolmuş olabilir)" : ""}` };
    jobs.push(...parseJSearch(await res.json().catch(() => null)));
  }
  return { jobs, requests };
}
