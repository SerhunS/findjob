import { createHash } from "node:crypto";
import { normalizeCompanyName } from "../collect/normalize";
import { norm } from "./seniority";

// Kümeleme anahtarında yok sayılan sözcükler: seviye ve çalışma biçimi. "Senior Backend Engineer" ile "Backend Engineer" aynı ilandır.
const NOISE = new Set(
  "senior sr junior jr mid middle lead principal staff intern internship stajyer staj yeni mezun new grad graduate entry level kidemli uzman yardimcisi remote uzaktan hybrid hibrit onsite m f d w x i".split(" "),
);

/** Başlığı kümeleme için sadeleştirir: parantez/köşeli içerik, " - Şehir" / "| Şehir" kuyruğu, ilanın kendi konumu, seviye sözcükleri atılır. */
export function normalizeTitle(title: string, location?: string | null): string {
  let t = title.replace(/\([^)]*\)|\[[^\]]*\]/g, " ");
  t = t.split(/\s+[-–—|@]\s+|\s*\|\s*/)[0]; // " - İstanbul", " | Remote", " @ Acme"
  const where = new Set(norm(location ?? "").split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2));
  const words = norm(t)
    .replace(/[^\p{L}\p{N}+#.]+/gu, " ")
    .split(" ")
    .filter((w) => w && !NOISE.has(w) && !where.has(w));
  return words.join(" ");
}

/** Aynı firma + aynı sadeleşmiş başlık + aynı ülke -> aynı küme kimliği. Firma ya da başlık boşsa null (ilan tek başınadır). */
export function clusterId(j: { companyName: string | null; title: string; location?: string | null; country?: string | null }): string | null {
  const c = normalizeCompanyName(j.companyName);
  const t = normalizeTitle(j.title, j.location);
  if (!c || !t) return null;
  return createHash("sha1").update(`${c}\u0000${t}\u0000${norm(j.country ?? "")}`).digest("hex").slice(0, 16);
}
