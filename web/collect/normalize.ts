import { parseLocation } from "../lib/geo";
import { norm } from "../lib/seniority";

export type RawJob = {
  source: string;
  externalId: string;
  url: string;
  title: string;
  companyName: string | null;
  location: string | null;
  country: string | null;
  remote: boolean | null;
  description: string | null;
  postedAt: Date | null;
};

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const decode = (s: string) =>
  s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });

// Greenhouse içeriği HTML'in kendisi entity-escape edilmiş gelir; önce bir kez çözülür.
export function htmlToText(html: string | null | undefined, maxLen = 20000): string | null {
  if (!html) return null;
  let s = /&lt;\w/.test(html) ? decode(html) : html;
  s = s
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(br|\/p|\/li|\/div|\/h[1-6])\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  s = decode(s).replace(/[ \t ]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
  return s ? s.slice(0, maxLen) : null;
}

// Hukuki ek ve dolgu sözcükleri (sondan atılır): "Yıldızhan Teks. San. Tic. Ltd Şti." -> "yildizhan teks".
const SUFFIX = new Set(
  "a s as ltd sti limited sirketi anonim san tic sanayi ticaret ve inc llc gmbh ag bv sa plc corp corporation co ltd. pty".split(" "),
);
const HIDDEN = new Set(["gizli firma", "gizli", "confidential"]);

// Tek yardımcı: company.normalized_name ve ilan eşlemesi bunu kullanır. Gizli firma için null döner.
export function normalizeCompanyName(name: string | null | undefined): string | null {
  if (!name) return null;
  const words = norm(name).replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ").filter(Boolean);
  while (words.length > 1 && SUFFIX.has(words[words.length - 1])) words.pop();
  const out = words.join(" ");
  return !out || HIDDEN.has(out) ? null : out;
}

/** Ülke kodu: verilen 2 harfli kod; yoksa konum metni Türkiye'deyse "TR" (kariyer.net ile aynı küme anahtarı için). */
export function countryOf(location: string | null, given: string | null): string | null {
  if (given && /^[A-Za-z]{2}$/.test(given.trim())) return given.trim().toUpperCase();
  const g = parseLocation([location, given].filter(Boolean).join(", "));
  return g.allTurkey || g.places.some((p) => p.countryCode === "TR") ? "TR" : null;
}
