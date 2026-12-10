// Uzaktan ilan kaynakları: RemoteOK ve Arbeitnow (açık JSON). İkisi de kaynağa link verilmesini şart koşar: ilan adresi her zaman kaynağın kendi sayfasıdır.
// Remotive ve Himalayas kullanılmaz: şartları başka bir sitede yeniden yayını yasaklıyor (araştırma, 10 Ara 2026).
import { htmlToText, type RawJob } from "./normalize";

export const REMOTEOK_SOURCE = "remoteok";
export const ARBEITNOW_SOURCE = "arbeitnow";
const UA = { "User-Agent": "findjob-collect/0.2 (+https://findjob-tau.vercel.app)", Accept: "application/json" };
const ARBEITNOW_PAGES = 3; // sayfa başı ~100 ilan; Arbeitnow ağırlıkla Almanya yerinde iş, yalnız uzaktanlar tutulur

type Item = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
const arr = (v: unknown): Item[] => (Array.isArray(v) ? (v as Item[]) : []);
const fromEpoch = (v: unknown) => (typeof v === "number" && v > 0 ? new Date(v * 1000) : null);
const fromIso = (v: unknown) => {
  const d = new Date(str(v));
  return Number.isNaN(d.getTime()) ? null : d;
};

/** RemoteOK: dizi; ilk öğe yasal uyarıdır (id'si yok, atlanır). */
export function parseRemoteOk(json: unknown): RawJob[] {
  const out: RawJob[] = [];
  for (const it of arr(json)) {
    const id = str(it.id);
    const title = str(it.position);
    const url = str(it.url) || (str(it.slug) ? `https://remoteok.com/remote-jobs/${str(it.slug)}` : "");
    if (!id || !title || !url) continue;
    out.push({
      source: REMOTEOK_SOURCE,
      externalId: id,
      url,
      title,
      companyName: str(it.company) || null,
      location: str(it.location) || null,
      country: null,
      remote: true,
      description: htmlToText(str(it.description)),
      postedAt: fromEpoch(it.epoch) ?? fromIso(it.date),
    });
  }
  return out;
}

/** Arbeitnow: { data: [...], links: { next } }. Yalnız `remote: true` ilanlar. */
export function parseArbeitnow(json: unknown): RawJob[] {
  const out: RawJob[] = [];
  for (const it of arr((json as Item)?.data)) {
    const id = str(it.slug);
    const title = str(it.title);
    const url = str(it.url);
    if (!id || !title || !url || it.remote !== true) continue;
    out.push({
      source: ARBEITNOW_SOURCE,
      externalId: id,
      url,
      title,
      companyName: str(it.company_name) || null,
      location: str(it.location) || null,
      country: null,
      remote: true,
      description: htmlToText(str(it.description)),
      postedAt: fromEpoch(it.created_at),
    });
  }
  return out;
}

export async function fetchRemoteOk(f: typeof fetch = fetch): Promise<RawJob[]> {
  const res = await f("https://remoteok.com/api", { headers: UA, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`remoteok ${res.status}`);
  return parseRemoteOk(await res.json());
}

export async function fetchArbeitnow(f: typeof fetch = fetch): Promise<RawJob[]> {
  const out: RawJob[] = [];
  for (let page = 1; page <= ARBEITNOW_PAGES; page++) {
    const res = await f(`https://www.arbeitnow.com/api/job-board-api?page=${page}`, { headers: UA, signal: AbortSignal.timeout(60_000) });
    if (!res.ok) throw new Error(`arbeitnow ${res.status}`);
    const json = (await res.json()) as Item;
    out.push(...parseArbeitnow(json));
    if (!(json?.links as Item | undefined)?.next) break;
  }
  return out;
}
