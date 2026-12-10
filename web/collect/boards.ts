import { htmlToText, type RawJob } from "./normalize";

export type BoardType = "greenhouse" | "lever" | "ashby" | "workable" | "smartrecruiters" | "recruitee" | "teamtailor" | "personio";
export const BOARD_TYPES: BoardType[] = ["greenhouse", "lever", "ashby", "workable", "smartrecruiters", "recruitee", "teamtailor", "personio"];
type Item = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" && Number.isFinite(v) ? String(v) : "");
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

const join = (...p: unknown[]) => p.map(str).filter(Boolean).join(", ") || null;

/** Workable: apply.workable.com/api/v1/widget/accounts/{slug}?details=true → { name, jobs: [...] }. */
export function parseWorkable(json: unknown, slug: string, companyName = slug): RawJob[] {
  const out: RawJob[] = [];
  const name = str((json as Item)?.name) || companyName;
  for (const it of arr((json as Item)?.jobs)) {
    const id = str(it.shortcode);
    const title = str(it.title);
    const url = str(it.url) || str(it.shortlink) || (id ? `https://apply.workable.com/${slug}/j/${id}/` : "");
    if (!id || !title || !url) continue;
    const loc0 = arr(it.locations).find((l) => l.hidden !== true);
    out.push({
      source: boardSource("workable", slug),
      externalId: id,
      url,
      title,
      companyName: name,
      location: loc0 ? join(loc0.city, loc0.region, loc0.country) : join(it.city, it.state, it.country),
      country: str(loc0?.countryCode) || null,
      remote: typeof it.telecommuting === "boolean" ? it.telecommuting : null,
      description: htmlToText([str(it.description), str(it.requirements)].filter(Boolean).join("\n")),
      postedAt: date(it.published_on) ?? date(it.created_at),
    });
  }
  return out;
}

/** SmartRecruiters liste: api.smartrecruiters.com/v1/companies/{id}/postings → { content: [...] }. Açıklama ayrı çağrıda (srDetailText). */
export function parseSmartRecruiters(json: unknown, slug: string, companyName = slug): RawJob[] {
  const out: RawJob[] = [];
  for (const it of arr((json as Item)?.content)) {
    const id = str(it.id);
    const title = str(it.name);
    if (!id || !title) continue;
    const loc = (it.location ?? {}) as Item;
    out.push({
      source: boardSource("smartrecruiters", slug),
      externalId: id,
      url: `https://jobs.smartrecruiters.com/${encodeURIComponent(slug)}/${encodeURIComponent(id)}`,
      title,
      companyName: str((it.company as Item | undefined)?.name) || companyName,
      location: str(loc.fullLocation) || join(loc.city, loc.region, loc.country),
      country: /^[a-z]{2}$/i.test(str(loc.country)) ? str(loc.country).toUpperCase() : null,
      remote: typeof loc.remote === "boolean" ? loc.remote : null,
      description: null,
      postedAt: date(it.releasedDate),
    });
  }
  return out;
}

/** SmartRecruiters ilan detayı → düz metin (jobAd.sections.*.text). */
export function srDetailText(json: unknown): string | null {
  const sec = ((((json as Item)?.jobAd as Item | undefined)?.sections ?? {}) as Item);
  return htmlToText(["companyDescription", "jobDescription", "qualifications", "additionalInformation"].map((k) => str((sec[k] as Item | undefined)?.text)).filter(Boolean).join("\n"));
}

/** Recruitee: {slug}.recruitee.com/api/offers/ → { offers: [...] }. */
export function parseRecruitee(json: unknown, slug: string, companyName = slug): RawJob[] {
  const out: RawJob[] = [];
  for (const it of arr((json as Item)?.offers)) {
    const id = str(it.id);
    const title = str(it.title);
    const url = str(it.careers_url) || str(it.url);
    if (!id || !title || !url || (it.status && str(it.status) !== "published")) continue;
    out.push({
      source: boardSource("recruitee", slug),
      externalId: id,
      url,
      title,
      companyName: str(it.company_name) || companyName,
      location: str(it.location) || join(it.city, it.country),
      country: str(it.country_code) ? str(it.country_code).toUpperCase() : null,
      remote: typeof it.remote === "boolean" ? it.remote : null,
      description: htmlToText([str(it.description), str(it.requirements)].filter(Boolean).join("\n")),
      postedAt: date(str(it.published_at).replace(" UTC", "Z").replace(" ", "T")) ?? date(it.created_at),
    });
  }
  return out;
}

// ---- XML (Teamtailor RSS, Personio) — küçük, bağımlılıksız okuyucu ----
const unCdata = (s: string) => s.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1");
const xmlDecode = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
/** `<tag>` (ad alanı önekli de olur) içeriği; CDATA açılır, entity çözülür. */
export function xmlTag(block: string, tag: string): string {
  const m = new RegExp(`<(?:[\\w-]+:)?${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${tag}>`, "i").exec(block);
  if (!m) return "";
  const raw = unCdata(m[1]);
  return (m[1].includes("<![CDATA[") ? raw : xmlDecode(raw)).trim();
}
const xmlBlocks = (xml: string, tag: string) => [...xml.matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "gi"))].map((m) => m[1]);

/** Teamtailor: {slug}.teamtailor.com/jobs.rss (RSS 2.0, tt: ad alanında konum). */
export function parseTeamtailor(xml: string, slug: string, companyName = slug): RawJob[] {
  const out: RawJob[] = [];
  const name = xmlTag(xml.slice(0, xml.search(/<item[\s>]/i) >>> 0), "title") || companyName;
  for (const b of xmlBlocks(xml, "item")) {
    const url = xmlTag(b, "link");
    const id = xmlTag(b, "guid") || url;
    const title = xmlTag(b, "title");
    if (!id || !title || !url) continue;
    const remoteStatus = xmlTag(b, "remoteStatus").toLowerCase();
    out.push({
      source: boardSource("teamtailor", slug),
      externalId: id,
      url,
      title,
      companyName: name,
      location: join(xmlTag(b, "city"), xmlTag(b, "country")),
      country: null,
      remote: remoteStatus === "fully" || remoteStatus === "remote" ? true : remoteStatus === "none" ? false : null,
      description: htmlToText(xmlTag(b, "description")),
      postedAt: date(xmlTag(b, "pubDate")),
    });
  }
  return out;
}

/** Personio: {slug}.jobs.personio.de/xml → <position> listesi. */
export function parsePersonio(xml: string, slug: string, companyName = slug): RawJob[] {
  const out: RawJob[] = [];
  for (const b of xmlBlocks(xml, "position")) {
    const id = xmlTag(b, "id");
    const title = xmlTag(b, "name");
    if (!id || !title) continue;
    const desc = xmlBlocks(b, "jobDescription").map((d) => [xmlTag(d, "name"), xmlTag(d, "value")].filter(Boolean).join("\n")).join("\n");
    const office = xmlTag(b, "office");
    out.push({
      source: boardSource("personio", slug),
      externalId: id,
      url: `https://${slug}.jobs.personio.de/job/${encodeURIComponent(id)}`,
      title,
      companyName: xmlTag(b, "subcompany") || companyName,
      location: office || null,
      country: null,
      remote: /\b(remote|uzaktan)\b/i.test(`${office} ${xmlTag(b, "schedule")}`) || null,
      description: htmlToText(desc),
      postedAt: date(xmlTag(b, "createdAt")),
    });
  }
  return out;
}

const UA = "findjob-collect/0.2 (+https://findjob-tau.vercel.app)";
const SR_DETAIL_CAP = 40; // pano başı açıklama çağrısı üst sınırı (SmartRecruiters listede açıklama vermez)

const ENDPOINT: Record<BoardType, (slug: string) => string> = {
  greenhouse: (s) => `https://boards-api.greenhouse.io/v1/boards/${s}/jobs?content=true`,
  lever: (s) => `https://api.lever.co/v0/postings/${s}?mode=json`,
  ashby: (s) => `https://api.ashbyhq.com/posting-api/job-board/${s}`,
  workable: (s) => `https://apply.workable.com/api/v1/widget/accounts/${s}?details=true`,
  smartrecruiters: (s) => `https://api.smartrecruiters.com/v1/companies/${s}/postings?limit=100`,
  recruitee: (s) => `https://${s}.recruitee.com/api/offers/`,
  teamtailor: (s) => `https://${s}.teamtailor.com/jobs.rss?per_page=200`,
  personio: (s) => `https://${s}.jobs.personio.de/xml?language=en`,
};
const PARSE_JSON = { greenhouse: parseGreenhouse, lever: parseLever, ashby: parseAshby, workable: parseWorkable, smartrecruiters: parseSmartRecruiters, recruitee: parseRecruitee };
const PARSE_XML = { teamtailor: parseTeamtailor, personio: parsePersonio };
const isXml = (t: BoardType): t is keyof typeof PARSE_XML => t in PARSE_XML;

/** Pano adı: boards.json'da "slug" ya da "slug|Görünen Ad". */
export function boardEntry(entry: string): { slug: string; name: string } {
  const [slug, name] = entry.split("|").map((x) => x.trim());
  return { slug, name: name || slug.charAt(0).toUpperCase() + slug.slice(1) };
}

// shortcut: alt alan adı tabanlı panolarda (recruitee/teamtailor/personio) slug yalnız [a-z0-9-] olmalı; boards.json elle düzenlenir.
export async function fetchBoard(type: BoardType, entry: string, f: typeof fetch = fetch): Promise<RawJob[]> {
  const { slug, name } = boardEntry(entry);
  const res = await f(ENDPOINT[type](encodeURIComponent(slug)), {
    headers: { "User-Agent": UA, Accept: isXml(type) ? "application/xml, application/rss+xml, text/xml" : "application/json" },
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`${type}:${slug} ${res.status}`);
  if (isXml(type)) return PARSE_XML[type](await res.text(), slug, name);
  const jobs = PARSE_JSON[type](await res.json(), slug, name);
  if (type === "smartrecruiters") {
    // Türkiye ilanları önce: açıklama çağrısı sınırlı.
    const order = [...jobs].sort((a, b) => Number(b.country === "TR") - Number(a.country === "TR"));
    for (const j of order.slice(0, SR_DETAIL_CAP)) {
      try {
        const r = await f(`https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(slug)}/postings/${encodeURIComponent(j.externalId)}`, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(20_000) });
        if (r.ok) j.description = srDetailText(await r.json());
      } catch {
        // açıklamasız kalır; kart yine gösterilir
      }
    }
  }
  return jobs;
}
