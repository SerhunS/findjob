import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { norm, parseExperience } from "../lib/seniority";
import { htmlToText, type RawJob } from "./normalize";

export const KARIYER_SOURCE = "kariyer.net";
const API = "https://candidatewebapigw.kariyer.net";
const SITE = "https://www.kariyer.net";
// F0-1 spike'ındaki gibi düz UA; tarayıcı UA'sı taklit edilmez.
const UA = "findjob-collect/0.1 (+https://github.com/SerhunS/findjob)";
const PAGE_SIZE = 2000;
const MAX_PAGES = 30;
const PAGE_DELAY_MS = 1500;
const DETAIL_DELAY_MS = 400;

type Item = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

function postedAt(it: Item): Date | null {
  // showTime "2026-11-16T08:40" Türkiye yerel saati (UTC+3, DST yok).
  const t = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(str(it.showTime));
  const d = t ? new Date(`${t[1]}T${t[2]}:00+03:00`) : /^\d{4}-\d{2}-\d{2}$/.test(str(it.postingDate)) ? new Date(`${str(it.postingDate)}T00:00:00+03:00`) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
}

function jobUrl(it: Item): string {
  const upstream = str((it.redirectedInformation as Item | undefined)?.redirectedJobUrl);
  try {
    const u = new URL(upstream);
    if (u.protocol === "https:" && u.hostname !== "stats.the-network.com") {
      for (const k of [...u.searchParams.keys()]) if (k.toLowerCase().startsWith("utm_")) u.searchParams.delete(k);
      return u.href;
    }
  } catch {
    /* geçersiz yönlendirme: kariyer.net sayfasına düş */
  }
  const p = str(it.jobUrl);
  return p.startsWith("/") && !p.startsWith("//") && !p.startsWith("/\\") ? SITE + p : "";
}

export function parseKariyerSearch(json: unknown): RawJob[] {
  const items = ((((json as Item)?.data as Item)?.jobs as Item)?.items ?? []) as Item[];
  const seen = new Set<string>(); // her sayfada tekrar eden 3 sponsorlu ilan
  const out: RawJob[] = [];
  for (const it of Array.isArray(items) ? items : []) {
    const id = it.id == null ? "" : String(it.id);
    const title = str(it.title);
    const url = jobUrl(it);
    if (!id || !title || !url || seen.has(id)) continue;
    seen.add(id);
    const wm = str(it.workModel).toLowerCase();
    out.push({
      source: KARIYER_SOURCE,
      externalId: id,
      url,
      title,
      companyName: str(it.companyName) || null,
      location: str(it.locationText) || str(it.allLocations) || null,
      country: "TR", // shortcut: kariyer.net ilanları Türkiye kabul edilir; yurt dışı ilan oranı küçük, sorun olursa locations[].countryId çözülür
      remote: wm === "remote" ? true : wm ? false : null,
      description: null,
      postedAt: postedAt(it),
    });
  }
  return out;
}

export type KariyerDetail = { description: string | null; levelRaw: string | null; experienceMin: number | null; experienceMax: number | null; closed: boolean };

// Yedek arama: `data` içinde { "Pozisyon Seviyesi": "Uzman" } ve [{ ad/başlık: "Pozisyon Seviyesi", value|text: "Uzman" }] biçimleri.
const LEVEL_LABEL = "pozisyon seviyesi";
const EXP_LABELS = ["deneyim", "deneyim suresi"];
const VALUE_KEYS = ["value", "values", "text", "description", "name"];
const asText = (v: unknown): string => (typeof v === "string" ? v.trim() : Array.isArray(v) ? v.map(asText).filter(Boolean).join(", ") : v && typeof v === "object" ? asText(VALUE_KEYS.map((k) => (v as Item)[k]).find((x) => x != null)) : "");

function findLabeled(node: unknown, labels: string[], depth = 0): string | null {
  if (!node || typeof node !== "object" || depth > 6) return null;
  const entries = Object.entries(node as Item);
  for (const [k, v] of entries) {
    if (labels.includes(norm(k)) && asText(v)) return asText(v);
    if (typeof v === "string" && labels.includes(norm(v))) {
      const val = VALUE_KEYS.map((x) => (node as Item)[x]).find((x) => x != null && x !== v);
      if (asText(val)) return asText(val);
    }
  }
  for (const [, v] of entries) {
    const r = findLabeled(v, labels, depth + 1);
    if (r) return r;
  }
  return null;
}

export function parseKariyerDetail(json: unknown): KariyerDetail {
  const data = (json as Item)?.data;
  const g = ((data as Item)?.jobGeneralInformation ?? {}) as Item;
  const description = htmlToText(str(g.qualificationsWithHtml)) ?? htmlToText(str(g.qualifications));
  // Gerçek sayfada doğrulandı (6 Ara 2026, ilan 4593502): jobPositionInformation.positionLevelText = "Uzman",
  // jobCandidateCriteria.experienceText = "Tecrübeli / Tecrübesiz". Etiket araması yedek olarak kalır.
  const pos = ((data as Item)?.jobPositionInformation ?? {}) as Item;
  const crit = ((data as Item)?.jobCandidateCriteria ?? {}) as Item;
  const levelRaw = str(pos.positionLevelText) || findLabeled(data, [LEVEL_LABEL]);
  const exp = str(crit.experienceText) || findLabeled(data, EXP_LABELS);
  const years = exp ? parseExperience(exp) : null;
  // shortcut: kapalı ilanın gövdesi doğrulanmadı; açıklaması olmayan ve "yayından kaldırıl..." diyen yanıt kapalı sayılır (404/410 ayrıca).
  const closed = description == null && /yayindan kaldir/.test(norm(JSON.stringify(json ?? "")));
  return { description, levelRaw, experienceMin: years?.min ?? null, experienceMax: years?.max ?? null, closed };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type KariyerResult = { jobs: RawJob[]; complete: boolean };

// shortcut: kariyer.net aramasında anahtar kelime parametresi doğrulanmadı; tüm pano (~12 sayfa) çekilip yerelde
// süzülür (başlık kuralları). Anahtar kelime filtresi doğrulanırsa istek sayısı düşürülür.
export async function fetchKariyer(log: (m: string) => void = () => {}, until = Infinity): Promise<KariyerResult> {
  const byId = new Map<string, RawJob>();
  let complete = false;
  for (let page = 1; page <= MAX_PAGES; page++) {
    if (Date.now() >= until) break; // süre doldu: yeni sayfa istenmez, complete=false kalır (kapanış yapılmaz)
    const res = await fetch(`${API}/search`, {
      method: "POST",
      headers: { "User-Agent": UA, Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ currentPage: page, size: PAGE_SIZE, sortType: "SortByDate", sortDirection: "Ascending" }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) throw new Error(`kariyer.net arama ${res.status}`);
    const json = await res.json();
    const raw = ((((json as Item)?.data as Item)?.jobs as Item)?.items ?? []) as unknown[];
    const before = byId.size;
    for (const j of parseKariyerSearch(json)) if (!byId.has(j.externalId)) byId.set(j.externalId, j);
    log(`kariyer.net sayfa ${page}: ${raw.length} satır, ${byId.size - before} yeni`);
    // Her sayfa size+3 satır döner (sponsorlu tekrarlar); size'dan kısa sayfa panonun sonudur.
    if (raw.length < PAGE_SIZE) {
      complete = true;
      break;
    }
    await sleep(PAGE_DELAY_MS);
  }
  return { jobs: [...byId.values()], complete };
}

export async function fetchKariyerDetail(externalId: string, timeoutMs = 30_000): Promise<KariyerDetail> {
  // shortcut: COLLECT_FIXTURES yalnızca e2e içindir (bkz. run.ts); ağ yerine örnek detay okunur (kariyer-detail-<id>.json varsa o, yoksa kariyer-detail.json).
  if (process.env.COLLECT_FIXTURES === "1") {
    const dir = join(process.cwd(), "collect", "fixtures");
    const f = join(dir, `kariyer-detail-${externalId.replace(/[^\w-]/g, "")}.json`);
    return parseKariyerDetail(JSON.parse(readFileSync(existsSync(f) ? f : join(dir, "kariyer-detail.json"), "utf8")));
  }
  const res = await fetch(`${API}/job?jobId=${encodeURIComponent(externalId)}`, {
    headers: { "User-Agent": UA, Accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (res.status === 404 || res.status === 410) return { description: null, levelRaw: null, experienceMin: null, experienceMax: null, closed: true };
  if (!res.ok) throw new Error(`kariyer.net detay ${res.status}`);
  return parseKariyerDetail(await res.json());
}

export const kariyerDetailDelay = () => sleep(DETAIL_DELAY_MS);
