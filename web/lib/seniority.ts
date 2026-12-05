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

function bucket(years: number): Seniority {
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

function fromKeywords(text: string, rules: [Seniority, RegExp][]): Seniority | null {
  const t = stripNegations(text).replace(/[-_/()|,.:;]/g, " ");
  for (const [level, re] of rules) if (re.test(t)) return level;
  return null;
}

export function detectSeniority(title: string, description = ""): JobSeniority {
  const ti = norm(title);
  const de = norm(description);
  // Başlık kazanır. Açıklamadaki "senior mühendisler size mentorluk yapar" gibi cümleler başlığı ezmez.
  const fromTitle = fromKeywords(ti, RULES) ?? fromYears(ti);
  if (fromTitle) return fromTitle;
  const y = fromYears(de, true);
  if (y) return y;
  // Açıklamada yalnızca güçlü yeni mezun ifadeleri sayılır ("stajyerlere mentorluk" yanıltıcı olabilir).
  return fromKeywords(de, RULES.filter(([l]) => l === "new_grad")) ?? "unknown";
}

// Seviyesi bilinmeyen ilan her kullanıcıya gösterilir; filtrelemeyi kullanıcı yapar.
export function matchesSeniority(job: JobSeniority, user: string[]): boolean {
  return job === "unknown" || user.includes(job);
}

// "Tüm mühendislik alanları" kullanıcıları için: staj + mühendislik başlığı.
export function isEngineeringInternship(title: string): boolean {
  const t = stripNegations(norm(title)).replace(/[-_/()|,.:;]/g, " ");
  return /\b(intern|interns|internship|staj\w*)\b/.test(t) && /(muhendis|engineer)/.test(t);
}
