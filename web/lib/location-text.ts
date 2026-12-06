import { norm } from "./seniority";

export const SHORT_LOCATION_MAX = 24;
const COUNTRIES = new Set(
  "turkey turkiye germany almanya netherlands hollanda uk united kingdom usa united states france fransa spain ispanya italy italya poland polonya ireland portugal austria switzerland canada".split(" "),
);
const TR = new Set(["turkey", "turkiye", "tum turkiye", "turkiye geneli", "all turkey", "turkey wide", "turkiye geneli"]);
const REMOTE = /^(?:remote|uzaktan|anywhere|worldwide|work from home|wfh|home office|evden|hybrid|hibrit)(?:\b|$)/;

/**
 * Kart için kısa konum: "İstanbul +3", "Tüm Türkiye", "Uzaktan" (en çok ~24 karakter).
 * shortcut: ham metin ayrıştırır; V1 yapısal yerleri (lib/geo/places) getirince bu işlev onlardan beslenecek biçimde değiştirilir, kart çağrısı aynı kalır.
 */
export function shortLocation(raw: string | null | undefined): string {
  // kariyer.net "İstanbul(Asya) +80 il daha": geo.ts ile aynı eşik, ≥20 il tüm Türkiye sayılır.
  const more = /\+\s*(\d+)\s*il\s+daha/i.exec(raw ?? "");
  if (more && Number(more[1]) >= 20) return "Tüm Türkiye";
  const text = (raw ?? "").replace(/\+\s*\d+\s*il\s+daha/i, " ").replace(/\([^)]*\)/g, " ").trim();
  if (!text) return "";
  const parts = text
    .split(/[;|/]|,|\s+[-–—]\s+/)
    .map((p) => p.replace(/\b(province|region|state|ili)\b/gi, "").replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const places: string[] = [];
  let remote = false;
  let turkey = false;
  for (const p of parts) {
    const n = norm(p);
    if (REMOTE.test(n)) remote = true;
    else if (TR.has(n)) turkey = true;
    else if (!COUNTRIES.has(n) && !places.some((x) => norm(x) === n)) places.push(p);
  }
  if (!places.length) return remote ? "Uzaktan" : turkey ? "Tüm Türkiye" : parts[0] ? clip(parts[0], 0) : "";
  const extra = places.length - 1 + (remote ? 1 : 0) + (more ? Number(more[1]) : 0);
  return clip(places[0], extra ? `+${extra}`.length + 1 : 0) + (extra ? ` +${extra}` : "");
}

const clip = (s: string, reserve: number) => {
  const max = SHORT_LOCATION_MAX - reserve;
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
};
