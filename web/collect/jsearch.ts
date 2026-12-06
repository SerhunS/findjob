// JSearch (OpenWeb Ninja / RapidAPI): LinkedIn/Indeed/Glassdoor ilanlarını toplar. RAPIDAPI_KEY yoksa hiç çağrılmaz.
// Uç nokta: güncel /search-v2, 404'te eski /search (çalışan yol koşu boyunca hatırlanır). Kota run.ts'te (JSEARCH_MONTHLY) hesaplanır.
import { countryOf, htmlToText, type RawJob } from "./normalize";

const HOST = "jsearch.p.rapidapi.com";
const PATHS = ["/search-v2", "/search"];

type Item = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const pick = (it: Item, keys: string[]) => keys.map((k) => str(it[k])).find(Boolean) ?? "";
const isObj = (v: unknown): v is Item => !!v && typeof v === "object" && !Array.isArray(v);

/** Eski şekil: {data: [...]}; yeni şekil: {data: {jobs: [...]}} (ya da results/data iç içe, kök jobs). İlk dizi alınır. */
function items(json: unknown): Item[] {
  const root = isObj(json) ? json : {};
  const d = root.data;
  for (const c of [d, isObj(d) ? (d.jobs ?? d.results ?? d.data) : null, root.jobs, root.results]) if (Array.isArray(c)) return c.filter(isObj);
  return [];
}

export function parseJSearch(json: unknown): RawJob[] {
  const out: RawJob[] = [];
  for (const it of items(json)) {
    const id = pick(it, ["job_id", "id"]);
    const title = pick(it, ["job_title", "title"]);
    const opt = Array.isArray(it.apply_options) && isObj(it.apply_options[0]) ? str(it.apply_options[0].apply_link) : "";
    const url = pick(it, ["job_apply_link", "apply_link", "job_url", "url", "job_google_link"]) || opt;
    if (!id || !title || !/^https?:\/\//i.test(url)) continue;
    const publisher = pick(it, ["job_publisher", "publisher"]);
    const pub = publisher.toLowerCase().replace(/[^a-z0-9]+/g, "") || "other";
    // LinkedIn kaynaklı: yayıncı LinkedIn ya da başvuru bağlantısı linkedin.com -> "linkedin:jsearch" (kartta "LinkedIn").
    const linkedin = pub.includes("linkedin") || /^https?:\/\/([a-z0-9-]+\.)*linkedin\.com(\/|$)/i.test(url);
    const d = new Date(pick(it, ["job_posted_at_datetime_utc", "posted_at"]) || (typeof it.job_posted_at_timestamp === "number" ? it.job_posted_at_timestamp * 1000 : NaN));
    const location = [pick(it, ["job_city"]), pick(it, ["job_state"]), pick(it, ["job_country"])].filter(Boolean).join(", ") || pick(it, ["job_location", "location"]) || null;
    out.push({
      source: linkedin ? "linkedin:jsearch" : `jsearch:${pub}`,
      externalId: id,
      url,
      title,
      companyName: pick(it, ["employer_name", "company_name", "company"]) || null,
      location,
      country: countryOf(location, pick(it, ["job_country"]) || null),
      remote: typeof it.job_is_remote === "boolean" ? it.job_is_remote : null,
      description: htmlToText(pick(it, ["job_description", "description"])),
      postedAt: Number.isNaN(d.getTime()) ? null : d,
    });
  }
  return out;
}

/** requests: gönderilen HTTP isteği; used: kotadan sayılan (404 hariç); done: tamamlanan sorgu sayısı. */
export type ApiResult = { jobs: RawJob[]; requests: number; used?: number; done?: number; error?: string };

/** Hata gövdesinden kısa, anahtarsız özet. */
export async function excerpt(res: Response, ...secrets: string[]): Promise<string> {
  let t = (await res.text().catch(() => "")).replace(/\s+/g, " ").trim().slice(0, 160);
  for (const s of secrets) if (s) t = t.split(s).join("***");
  return t;
}

/** Sorguları sırayla çalıştırır; kota/yetki hatasında (401/403/429) durur, o ana kadarki ilanlar korunur. */
export async function fetchJSearch(queries: string[], key: string, until = Infinity, fetchImpl: typeof fetch = fetch, log: (s: string) => void = () => {}): Promise<ApiResult> {
  const jobs: RawJob[] = [];
  let requests = 0;
  let used = 0;
  let done = 0;
  let path = 0; // PATHS dizini; 404'te bir sonrakine geçilir, çalışan yol sonraki sorgularda korunur
  const res = (error?: string): ApiResult => ({ jobs, requests, used, done, ...(error ? { error } : {}) });
  for (const q of queries) {
    if (Date.now() >= until) return res("süre doldu");
    for (;;) {
      requests++;
      const r = await fetchImpl(`https://${HOST}${PATHS[path]}?${new URLSearchParams({ query: q, page: "1", num_pages: "1", country: "tr" })}`, {
        headers: { "X-RapidAPI-Key": key, "X-RapidAPI-Host": HOST },
        signal: AbortSignal.timeout(30_000),
      }).catch((e: Error) => e);
      if (r instanceof Error) return res(`jsearch ağ hatası: ${r.message}`);
      if (r.status === 404 && path < PATHS.length - 1) {
        log(`jsearch ${PATHS[path]} 404, ${PATHS[path + 1]} denenecek`);
        path++;
        continue;
      }
      used++;
      if (!r.ok) {
        const body = await excerpt(r, key);
        const msg = `jsearch ${r.status} (${PATHS[path]})${r.status === 429 || r.status === 403 ? " (kota dolmuş olabilir)" : ""}${body ? `: ${body}` : ""}`;
        log(msg);
        return res(msg);
      }
      jobs.push(...parseJSearch(await r.json().catch(() => null)));
      done++;
      break;
    }
  }
  return res();
}
