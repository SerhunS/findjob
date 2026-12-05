import { htmlToText, type RawJob } from "./normalize";

export const REMOTIVE_SOURCE = "remotive";
const URL_ = "https://remotive.com/api/remote-jobs?category=software-dev";

type Item = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export function parseRemotive(json: unknown): RawJob[] {
  const jobs = (json as Item)?.jobs;
  const out: RawJob[] = [];
  for (const it of Array.isArray(jobs) ? (jobs as Item[]) : []) {
    const id = it.id == null ? "" : String(it.id);
    const title = str(it.title);
    const url = str(it.url);
    if (!id || !title || !url) continue;
    const d = new Date(str(it.publication_date));
    out.push({
      source: REMOTIVE_SOURCE,
      externalId: id,
      url,
      title,
      companyName: str(it.company_name) || null,
      location: str(it.candidate_required_location) || null,
      country: null,
      remote: true,
      description: htmlToText(str(it.description)),
      postedAt: Number.isNaN(d.getTime()) ? null : d,
    });
  }
  return out;
}

export async function fetchRemotive(): Promise<RawJob[]> {
  const res = await fetch(URL_, { headers: { "User-Agent": "findjob-collect/0.1", Accept: "application/json" }, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`remotive ${res.status}`);
  return parseRemotive(await res.json());
}
