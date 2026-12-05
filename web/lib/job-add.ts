// "LinkedIn ilanı ekle": yapıştırılan metinden ya da herkese açık sayfadan ilan taslağı çıkarır.
import { aiAvailable, aiChat } from "./ai";

export type Draft = { title: string; company: string; location: string; description: string; url: string };
const clip = (s: unknown, n: number) => (typeof s === "string" ? s.trim().slice(0, n) : "");

/** Yalnızca http(s) adresi; yerel/IP adresleri kabul edilmez (sunucu tarafı getirme için). */
export function cleanUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes(".") || /^[\d.]+$|^\[|\.local$|\.internal$/i.test(u.hostname)) return null;
    u.hash = "";
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|trk|refid|trackingid)/i.test(k)) u.searchParams.delete(k);
    return u.href;
  } catch {
    return null;
  }
}

export const isLinkedIn = (url: string) => /(^|\.)linkedin\.com$/i.test(new URL(url).hostname);

/** Kural tabanlı: ilk satır unvan; ikinci satır "Firma · Yer" ya da yalnız firma; yer için bir sonraki kısa satır. */
export function parseJobText(text: string): Omit<Draft, "url"> {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const [title = "", second = "", third = ""] = lines;
  let company = "";
  let location = "";
  const parts = second.split(/\s+[·•|]\s+/);
  if (parts.length >= 2) [company, location] = parts;
  else if (second.length <= 80) {
    company = second;
    if (third.length <= 80 && /,|remote|uzaktan|hybrid|hibrit/i.test(third)) location = third.split(/\s+[·•|]\s+/)[0];
  }
  return { title: clip(title, 200), company: clip(company, 150), location: clip(location, 150), description: clip(text, 20000) };
}

/** og:title / og:description meta etiketlerinden (LinkedIn: "Firma hiring Unvan in Yer | LinkedIn"). */
export function parseJobHtml(html: string): Omit<Draft, "url"> | null {
  const meta = (p: string) => {
    const m = new RegExp(`<meta[^>]+(?:property|name)=["']${p}["'][^>]*content=["']([^"']*)["']|<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${p}["']`, "i").exec(html);
    return (m?.[1] ?? m?.[2] ?? "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();
  };
  const og = meta("og:title").replace(/\s*\|\s*LinkedIn\s*$/i, "");
  if (!og) return null;
  const m = /^(.+?) (?:hiring|is hiring|işe alıyor|aranıyor) (.+?)(?: in (.+))?$/i.exec(og);
  const description = meta("og:description");
  return m
    ? { title: clip(m[2], 200), company: clip(m[1], 150), location: clip(m[3], 150), description: clip(description, 20000) }
    : { title: clip(og, 200), company: "", location: "", description: clip(description, 20000) };
}

/** Herkese açık sayfayı 8 sn içinde okur; yönlendirme/engel/hata olursa null (kullanıcıdan metin istenir). */
export async function fetchJobPage(url: string, fetchImpl: typeof fetch = fetch): Promise<Omit<Draft, "url"> | null> {
  try {
    // redirect: manual -> yönlendirmeyle iç ağa kaçış yok; shortcut: DNS yeniden bağlama (rebinding) önlenmedi, kullanıcı başına küçük risk.
    const res = await fetchImpl(url, { redirect: "manual", headers: { "User-Agent": "Mozilla/5.0 (compatible; findjob-preview/0.1)", Accept: "text/html" }, signal: AbortSignal.timeout(8_000) });
    if (!res.ok) return null;
    return parseJobHtml((await res.text()).slice(0, 500_000));
  } catch {
    return null;
  }
}

/** Yapay zekâ varsa unvan/firma/yer ondan alınır (açıklama hep yapıştırılan metindir); hata olursa kurallar. */
export async function draftFromText(text: string, url: string, chat: typeof aiChat = aiChat, ai = aiAvailable()): Promise<Draft> {
  const rules = parseJobText(text);
  let out = rules;
  if (ai) {
    const r = (await chat({ system: 'İş ilanı metninden JSON çıkar: {"title","company","location"}. Metinde olmayanı uydurma; bilinmeyen alan boş string.', user: text.slice(0, 6000), json: true })) as Record<string, unknown> | null;
    if (r && clip(r.title, 200)) out = { ...rules, title: clip(r.title, 200), company: clip(r.company, 150), location: clip(r.location, 150) };
  }
  return { ...out, url };
}
