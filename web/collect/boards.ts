import { htmlToText, type RawJob } from "./normalize";

export type BoardType = "greenhouse" | "lever" | "ashby";
type Item = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const date = (v: unknown) => {
  const d = typeof v === "number" ? new Date(v) : new Date(str(v));
  return Number.isNaN(d.getTime()) ? null : d;
};
const arr = (v: unknown): Item[] => (Array.isArray(v) ? (v as Item[]) : []);
const isRemoteText = (s: string) => /\bremote\b|uzaktan/i.test(s);

// Kaynak adı "greenhouse:gitlab": her pano bağımsız kapanış birimidir.
export const boardSource = (type: BoardType, slug: string) => `${type}:${slug}`;

export function parseGreenhouse(json: unknown, slug: string, companyName = slug): RawJob[] {
  const out: RawJob[] = [];
  for (const it of arr((json as Item)?.jobs)) {
    const id = it.id == null ? "" : String(it.id);
    const title = str(it.title);
    const url = str(it.absolute_url);
    if (!id || !title || !url) continue;
    const loc = str((it.location as Item | undefined)?.name);
    out.push({
      source: boardSource("greenhouse", slug),
      externalId: id,
      url,
      title,
      companyName: str(it.company_name) || companyName,
      location: loc || null,
      country: null,
      remote: loc ? isRemoteText(loc) || null : null,
      description: htmlToText(str(it.content)),
      postedAt: date(it.first_published) ?? date(it.updated_at),
    });
  }
  return out;
}

export function parseLever(json: unknown, slug: string, companyName = slug): RawJob[] {
  const out: RawJob[] = [];
  for (const it of arr(json)) {
    const id = str(it.id);
    const title = str(it.text);
    const url = str(it.hostedUrl);
    if (!id || !title || !url) continue;
    const wt = str(it.workplaceType).toLowerCase();
    out.push({
      source: boardSource("lever", slug),
      externalId: id,
      url,
      title,
      companyName,
      location: str((it.categories as Item | undefined)?.location) || null,
      country: str(it.country) || null,
      remote: wt === "remote" ? true : wt && wt !== "unspecified" ? false : null,
      description: str(it.descriptionPlain) ? str(it.descriptionPlain).slice(0, 20000) : htmlToText(str(it.description)),
      postedAt: date(it.createdAt),
    });
  }
  return out;
}

export function parseAshby(json: unknown, slug: string, companyName = slug): RawJob[] {
  const out: RawJob[] = [];
  for (const it of arr((json as Item)?.jobs)) {
    const id = str(it.id);
    const title = str(it.title);
    const url = str(it.jobUrl);
    if (!id || !title || !url || it.isListed === false) continue;
    const addr = ((it.address as Item | undefined)?.postalAddress ?? {}) as Item;
    out.push({
      source: boardSource("ashby", slug),
      externalId: id,
      url,
      title,
      companyName,
      location: str(it.location) || null,
      country: str(addr.addressCountry) || null,
      remote: typeof it.isRemote === "boolean" ? it.isRemote : null,
      description: str(it.descriptionPlain) ? str(it.descriptionPlain).slice(0, 20000) : htmlToText(str(it.descriptionHtml)),
      postedAt: date(it.publishedAt),
    });
  }
  return out;
}

const ENDPOINT: Record<BoardType, (slug: string) => string> = {
  greenhouse: (s) => `https://boards-api.greenhouse.io/v1/boards/${s}/jobs?content=true`,
  lever: (s) => `https://api.lever.co/v0/postings/${s}?mode=json`,
  ashby: (s) => `https://api.ashbyhq.com/posting-api/job-board/${s}`,
};
const PARSE = { greenhouse: parseGreenhouse, lever: parseLever, ashby: parseAshby };

// shortcut: firma adı slug'dan türetilir ("gitlab"); panolar firma adını vermiyor. Görünüm adı gerekirse boards.json'a ad alanı eklenir.
export async function fetchBoard(type: BoardType, slug: string): Promise<RawJob[]> {
  const res = await fetch(ENDPOINT[type](encodeURIComponent(slug)), {
    headers: { "User-Agent": "findjob-collect/0.1", Accept: "application/json" },
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`${type}:${slug} ${res.status}`);
  return PARSE[type](await res.json(), slug, slug.charAt(0).toUpperCase() + slug.slice(1));
}
