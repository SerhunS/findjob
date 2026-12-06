import { norm } from "./seniority";

// Hukuki ek ve sektör dolgusu (norm() biçiminde: küçük harf, aksansız). Yalnızca ADIN SONUNDAKİ kesintisiz dizi atılır:
// "temser celik iml isi mak san ve tic ltd sti" -> "temser celik". "Bilişim/Yazılım/Teknoloji" gibi anlamlı sözcükler dolgu değildir.
const FILLER = new Set(
  ("as ltd sti limited sirketi sirket anonim san sanayi tic ticaret ticari ve iml imalat isi mak makina makine paz pazarlama ith ihr ithalat ihracat hiz hizmetleri koll kollektif " +
    "inc llc gmbh ag bv sa plc corp corporation co pty ltda").split(" "),
);
// Büyük harfle kalacak kısaltmalar. shortcut: küçük sabit liste; "ASELSAN" gibi marka adları Türkçe başlık biçimine düşer ("Aselsan").
const ACRONYMS = new Set("IBM SAP ING THY KPMG BMW AWS HP TAV ABB SKF PTT SGS BSH MNG LC TRT".split(" "));
// Büyük harfli İngilizce adlarda "I" noktasız ı olmasın ("INTERNATIONAL" -> "International").
// shortcut: sezgisel (sonek listesi); Türkçe/İngilizce ayrımı gerçek bir dil tespiti değildir.
const ENGLISH = /(?:TION|TIONS|ING|IES|ICS|IAL|IONAL|IVE|ITY|WARE|SIGHT|DIGITAL|LIMITED|INDUSTRIES)$/;
const ABBR = /^(?:\p{L}{1,4}\.)+\p{L}{0,4}\.?$/u; // "A.Ş." "LTD.ŞTİ." "TİC.A.Ş" "SAN."
const SEP = /\s+[-–—]\s+/;

function tokens(s: string): string[] {
  const out: string[] = [];
  for (const chunk of s.replace(/[,;]+/g, " ").split(/\s+/).filter(Boolean)) {
    if (ABBR.test(chunk)) out.push(...chunk.split(".").filter(Boolean));
    else out.push(chunk.replace(/\.+$/, ""));
  }
  // "A" "Ş" / "A" "S" -> tek "AŞ" belirteci ("Vitamin A" sondaki tek A olarak kalır).
  const merged: string[] = [];
  for (let i = 0; i < out.length; i++) {
    if (norm(out[i]) === "a" && ["s"].includes(norm(out[i + 1] ?? ""))) {
      merged.push("AŞ");
      i++;
    } else merged.push(out[i]);
  }
  return merged;
}

const isFiller = (t: string) => FILLER.has(norm(t)) || norm(t) === "as" || /^[&.]$/.test(t);

function strip(s: string): { text: string; cut: boolean } {
  const t = tokens(s);
  let end = t.length;
  while (end > 1 && isFiller(t[end - 1])) end--;
  return { text: t.slice(0, end).join(" "), cut: end < t.length };
}

function titleWord(w: string): string {
  if (ACRONYMS.has(w) || /\d/.test(w)) return w;
  const loc = ENGLISH.test(w) ? "en" : "tr";
  return w
    .toLocaleLowerCase(loc)
    .split(/([-'’/])/)
    .map((p) => p.charAt(0).toLocaleUpperCase(loc) + p.slice(1))
    .join("");
}

/**
 * Hukuki firma adı -> okunur ad. Hukuki ek/dolgu atılır, " - MARKA" varsa marka alınır,
 * tamamı büyük harfli ad Türkçe başlık biçimine çevrilir; karışık harfli ad ("Databricks") olduğu gibi kalır.
 */
export function displayCompanyName(legal: string | null | undefined): string {
  const raw = (legal ?? "").trim().replace(/\s+/g, " ");
  if (!raw) return "";
  let name = raw;
  const [left, ...rest] = raw.split(SEP);
  const brand = rest.join(" - ").trim();
  if (brand && strip(left).cut) name = brand;
  const s = strip(name).text;
  if (!s || isFiller(s)) return name; // yalnız hukuki ek kalırsa boş ad üretilmez
  return /\p{Ll}/u.test(s) ? s : s.split(" ").map((w) => titleWord(w)).join(" ");
}

/** Gösterilecek firma adı: saklı display_name, yoksa hesaplanan. */
export const companyLabel = (c: { name: string; displayName?: string | null }): string => c.displayName || displayCompanyName(c.name) || c.name;
