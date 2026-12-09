import type { JobSeniority, Seniority } from "./taxonomy";

// Küçük harf + Türkçe İ/ı + aksan temizliği: "Yıl", "STAJYER", "Mühendis" -> "yil", "stajyer", "muhendis".
export function norm(s: string): string {
  return s
    .replace(/[İIı]/g, "i")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[–—]/g, "-");
}

// Olumsuzlama ("stajyer değil", "not an intern", "no interns") anahtar kelime sayılmasın.
function stripNegations(t: string): string {
  return t
    .replace(/\b\w+\s+(degil|olmayan|aramiyoruz)\b/g, " ")
    .replace(/\b(not|no|non)\s+(an?\s+)?\w+/g, " ");
}

// Başlıkta sıra önemli: staj > yeni mezun > senior > junior > mid.
const RULES: [Seniority, RegExp][] = [
  ["intern", /\b(intern|interns|internship|internships|staj\w*)\b/],
  ["new_grad", /\b(new grad\w*|graduate (program\w*|engineer\w*|developer\w*)|fresh graduate\w*|entry level|yeni mezun\w*)\b/],
  ["senior", /\b(senior|sr|lead|principal|staff (engineer|software|developer)\w*|kidemli)\b/],
  ["junior", /\b(junior|jr)\b/],
  ["mid", /\b(mid|mid level|midlevel|intermediate|orta seviye)\b/],
];

const YEAR = String.raw`(?:years?|yrs?|yil\w*)`;
const RANGE = new RegExp(String.raw`(?<!\d)(\d{1,2})\s*(?:-|to|ile)\s*(\d{1,2})\s*\+?\s*${YEAR}\b`);
const SINGLE = new RegExp(String.raw`(?<![\d-])(\d{1,2})\s*\+?\s*${YEAR}\b`);

export function bucket(years: number): Seniority {
  if (years <= 0) return "new_grad";
  if (years <= 2) return "junior";
  if (years <= 4) return "mid";
  return "senior";
}

// Açıklamada yıl ifadesi yanında deneyim sözcüğü yoksa sayılmaz ("10 years of company history").
const EXP = /(experience|experienced|deneyim|tecrube|professional|industry)/;
const nearExp = (text: string, m: RegExpExecArray) => EXP.test(text.slice(Math.max(0, m.index - 30), m.index + m[0].length + 40));

function fromYears(text: string, needExp = false): Seniority | null {
  const r = RANGE.exec(text);
  if (r && (!needExp || nearExp(text, r))) return bucket(Math.floor((Number(r[1]) + Number(r[2])) / 2));
  const s = SINGLE.exec(text);
  return s && (!needExp || nearExp(text, s)) ? bucket(Number(s[1])) : null;
}

/** "En az 3 yıl" -> {3,null}; "3-5 yıl" -> {3,5}; "Deneyimsiz" -> {0,0}; "Deneyimli" -> null (yıl yok). */
export function parseExperience(text: string): { min: number; max: number | null } | null {
  const t = norm(text);
  // "Tecrübeli / Tecrübesiz" = deneyim şartı yok; seviye bilgisi taşımaz.
  if (/\b(deneyimli|tecrubeli)\b/.test(t) && /\b(deneyimsiz|tecrubesiz)\b/.test(t)) return null;
  if (/\b(deneyimsiz|tecrubesiz)\b/.test(t)) return { min: 0, max: 0 };
  const r = RANGE.exec(t);
  if (r) return { min: Number(r[1]), max: Number(r[2]) };
  const s = SINGLE.exec(t);
  return s ? { min: Number(s[1]), max: null } : null;
}
const bucketRange = (min: number, max: number | null) => bucket(max == null ? min : Math.floor((min + max) / 2));

// kariyer.net "Pozisyon Seviyesi" -> seviye. Sıra önemli: "Uzman Yardımcısı" uzmandan, "Orta Düzey Yönetici" yöneticiden önce.
// shortcut: gerçek değer listesi doğrulanmadı (görevdeki örneklerden); "Uzman" mid/senior arasında belirsiz, düşük güvenle mid sayılır.
export const LEVEL_MAP: [RegExp, Seniority, number][] = [
  [/\b(stajyer|staj|intern\w*|ogrenci)\b/, "intern", 0.9],
  [/\b(yeni baslayan|yeni mezun|giris seviye\w*|entry)\b/, "new_grad", 0.7],
  [/\buzman yardimcisi\b/, "junior", 0.7],
  [/\b(orta duzey|orta seviye|mid)\b/, "mid", 0.7],
  [/\b(yonetici|mudur|direktor|kidemli|lider\w*|sef|senior|executive)\b/, "senior", 0.7],
  [/\buzman\b/, "mid", 0.5],
];
export function fromLevel(raw: string | null | undefined): { level: Seniority; confidence: number } | null {
  const t = norm(raw ?? "");
  for (const [re, level, confidence] of LEVEL_MAP) if (re.test(t)) return { level, confidence };
  return null;
}

function fromKeywords(text: string, rules: [Seniority, RegExp][]): Seniority | null {
  const t = stripNegations(text).replace(/[-_/()|,.:;]/g, " ");
  for (const [level, re] of rules) if (re.test(t)) return level;
  return null;
}

export type SenioritySource = "field" | "years" | "title" | "desc" | "model" | "ai" | "user";
export const SENIORITY_SOURCES: readonly SenioritySource[] = ["field", "years", "title", "desc", "model", "ai", "user"];
export type Resolved = { seniority: JobSeniority; source: SenioritySource | null; confidence: number };
/** kariyer.net yapısal alanları: ham "Pozisyon Seviyesi" + "Deneyim" yılları. */
export type LevelHints = { levelRaw?: string | null; experienceMin?: number | null; experienceMax?: number | null };

const res = (seniority: JobSeniority, source: SenioritySource, confidence: number): Resolved => ({ seniority, source, confidence });

/**
 * Sıra: başlıktaki anahtar sözcük > başlıktaki yıl > staj etiketi > alandaki deneyim yılı > açıklamadaki yıl > etiket > açıklamada yeni mezun.
 * Yıllar etiketle çelişirse yıl kazanır ("Orta Düzey" + "1-2 yıl" -> junior); staj etiketi yıla yenilmez (yıl sayısı tür değiştirmez).
 */
export function resolveSeniority(title: string, description = "", hints: LevelHints = {}): Resolved {
  const ti = norm(title);
  const de = norm(description);
  // Başlık kazanır. Açıklamadaki "senior mühendisler size mentorluk yapar" gibi cümleler başlığı ezmez.
  const kw = fromKeywords(ti, RULES);
  if (kw && kw !== "intern") {
    // Plan K19: başlık etiketi ile istenen yıl çelişirse yıl kazanır ("Junior" + "3-5 yıl" -> mid).
    const yrs = fromYears(ti) ?? (hints.experienceMin != null ? bucketRange(hints.experienceMin, hints.experienceMax ?? null) : fromYears(de, true));
    return yrs && yrs !== kw ? res(yrs, "years", 0.8) : res(kw, "title", 0.9);
  }
  if (kw) return res(kw, "title", 0.9);
  const ty = fromYears(ti);
  if (ty) return res(ty, "years", 0.8);
  const label = fromLevel(hints.levelRaw);
  if (label?.level === "intern") return res("intern", "field", label.confidence);
  if (hints.experienceMin != null) return res(bucketRange(hints.experienceMin, hints.experienceMax ?? null), "years", 0.85);
  const dy = fromYears(de, true);
  if (dy) return res(dy, "years", 0.75);
  if (label) return res(label.level, "field", label.confidence);
  // Açıklamada yalnızca güçlü yeni mezun ifadeleri sayılır ("stajyerlere mentorluk" yanıltıcı olabilir).
  const ng = fromKeywords(de, RULES.filter(([l]) => l === "new_grad"));
  return ng ? res(ng, "desc", 0.6) : { seniority: "unknown", source: null, confidence: 0 };
}

export const detectSeniority = (title: string, description = ""): JobSeniority => resolveSeniority(title, description).seniority;

// Seviyesi bilinmeyen ilan her kullanıcıya gösterilir; filtrelemeyi kullanıcı yapar.
export function matchesSeniority(job: JobSeniority, user: string[]): boolean {
  return job === "unknown" || user.includes(job);
}

// Mühendislik stajı başlığı (toplayıcı saklar; yazılım/BT alanı olmayanlar yazılım profillerinde gösterilmez).
export function isEngineeringInternship(title: string): boolean {
  const t = stripNegations(norm(title)).replace(/[-_/()|,.:;]/g, " ");
  return /\b(intern|interns|internship|staj\w*)\b/.test(t) && /(muhendis|engineer)/.test(t);
}
