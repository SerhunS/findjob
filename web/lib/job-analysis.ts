// İlan analizi: ilan metninden yapılandırılmış gereksinimler/sorumluluklar/meslek (skill: lib/ai/skills/job-analysis) ve kural tabanlı eşdeğeri.
// Bu dosya saf (DB/AI yok): tipler, kural tabanlı analiz, alıntı doğrulama, puanlamanın kural girdileri (ruleInputs). DB tarafı: lib/job-analysis-db.ts.
import { createHash } from "node:crypto";
import { extractSkills } from "./ad-skills";
import { fold } from "./cv-extract";
import { detectFields } from "./fields";
import { EDU_LEVELS, langLabel, requiredEducation, requiredLanguages, requiredYears, splitSegments, textLang, type Segment } from "./score-parse";
import { resolveSeniority } from "./seniority";
import { findSkills, skillName } from "./skills";
import type { Field, JobSeniority } from "./taxonomy";

/** İstem, şema ya da kural mantığı değişince artırılır (saklı analizler bayatlar, gece yeniden üretilir). Beceri sözlüğü (lib/skills/*.json) sırası değişirse de artırılmalı: skillIds sözlük dizinidir. */
export const ANALYSIS_VERSION = 1;
/** Puanlamanın ilan metninden okuduğu üst sınır (lib/score.ts prepareJob ile aynı). */
export const DESC_CAP = 8000;

export const REQ_KINDS = ["skill", "experience", "education", "language", "certificate", "license", "location", "work_mode", "other"] as const;
export type RequirementKind = (typeof REQ_KINDS)[number];
export const EDU_IDS = ["lise", "onlisans", "lisans", "yuksek_lisans", "doktora"] as const;
export type EduId = (typeof EDU_IDS)[number]; // EDU_LEVELS dizinine karşılık gelir (0 lise .. 4 doktora)

export type Requirement = {
  kind: RequirementKind;
  /** Kısa, normalleştirilmiş etiket ("Node.js", "Gıda Mühendisliği mezunu", "HACCP"). */
  text: string;
  /** İlan metninden birebir alıntı (boşluk/büyük-küçük harf farkı hariç). */
  quote: string;
  /** Zorunlu mu (true) tercih mi (false). */
  must: boolean;
  /** Yalnız experience: istenen yıl (0–30). */
  years?: number;
  /** Yalnız education. */
  level?: EduId;
  /** Yalnız education: bölüm/alan ("Bilgisayar Mühendisliği"). */
  department?: string;
  /** Yalnız language: dil kimliği ("tr", "en", ...; bilinmiyorsa küçük harfli ham ad). */
  lang?: string;
  /** Yalnız skill: lib/skills sözlük dizinleri (sözlükte yoksa yok). */
  skillIds?: number[];
};
export type Responsibility = { text: string; quote: string };

export type JobAnalysis = {
  requirements: Requirement[];
  responsibilities: Responsibility[];
  /** Kısa meslek etiketi ("Gıda Mühendisi", "Backend Developer"). */
  occupation: string;
  /** Yalnız yazılım/BT rolü ve 12 alandan birine uyuyorsa true (o zaman fields dolu). */
  isSoftware: boolean;
  fields: Field[];
  seniority: JobSeniority;
  sector?: string;
};

/** lib/score.ts prepareJob'un ilan metninden okuduğu girdiler; saklanınca puanlama açıklamayı yeniden ayrıştırmaz. */
export type RuleInputs = { required: number[]; preferred: number[]; reqYears: number | null; reqEdu: number | null; reqLangs: string[]; adLang: string | null };
export type StoredAnalysis = JobAnalysis & { rules: RuleInputs };
export type AnalysisSource = "ai" | "rules";

export type AnalysisInput = { title: string; description: string | null; source: string; company?: string | null };

export const MAX_REQUIREMENTS = 40;
export const MAX_RESPONSIBILITIES = 8;
export const TEXT_MAX = 80;
export const QUOTE_MAX = 240;
const MAX_SKILLS_PER_KIND = 25;
/** Bundan kısa ilan "önemsiz" sayılır: gereksinim çıkmaması hata değildir, yapay zekâya gönderilmez. */
export const TRIVIAL_CHARS = 200;

export const adDesc = (d: string | null | undefined): string => (d ?? "").slice(0, DESC_CAP);

/** Başlık + açıklama (ilk DESC_CAP karakter) içeriğinin özeti; içerik değişince analiz yenilenir. SQL karşılığı: md5(title || E'\n' || left(coalesce(description,''), DESC_CAP)). */
export const contentHash = (title: string, description: string | null | undefined): string => {
  const d = description ?? "";
  const head = d.length > DESC_CAP ? Array.from(d.slice(0, DESC_CAP * 2)).slice(0, DESC_CAP).join("") : d; // PG left() karakter sayar, JS slice kod birimi
  return createHash("md5").update(`${title}\n${head}`).digest("hex");
};
export const HASH_SQL = (t: string, d: string) => `md5(${t} || E'\\n' || left(coalesce(${d}, ''), ${DESC_CAP}))`;

/** Karşılaştırma biçimi: Türkçe-duyarlı küçük harf (lib/cv-extract fold) + boşluk sadeleştirme. */
export const flat = (s: string): string => fold(s).replace(/\s+/g, " ").trim();

/** Alıntı, ilan metninde (başlık + açıklama) birebir geçiyor mu? `hay` flat() ile hazırlanmış olmalı. */
export const quoteFound = (hay: string, quote: string): boolean => {
  const q = flat(quote);
  return q.length >= 3 && hay.includes(q);
};
export const haystackOf = (title: string, description: string | null | undefined): string => flat(`${title}\n${adDesc(description)}`);

/** Kod noktası güvenli kırpma (JSON/jsonb'de yalnız yüksek vekil karakter kalmasın). */
export const cut = (s: string, n: number): string => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length <= n ? t : Array.from(t).slice(0, n).join("");
};

// ---- Puanlamanın kural girdileri ----
const ruleInputsOf = (title: string, desc: string, segs: Segment[], source?: string | null): RuleInputs => {
  const { required, preferred } = extractSkills(title, segs, source);
  return { required, preferred, reqYears: requiredYears(segs), reqEdu: requiredEducation(segs), reqLangs: requiredLanguages(segs), adLang: textLang(`${title}\n${desc}`) };
};

/** lib/score.ts prepareJob'un ilan metninden çıkardığı değerler (tek kaynak: prepareJob bunu kullanır). */
export function ruleInputs(j: { title: string; description?: string | null; source?: string | null }): RuleInputs {
  const desc = adDesc(j.description);
  return ruleInputsOf(j.title, desc, splitSegments(desc), j.source);
}

// ---- Kural tabanlı analiz ----
const live = (s: Segment) => s.section !== "about" && s.section !== "benefits" && s.section !== "legal";
const isMust = (s: Segment) => s.kind !== "preferred";
const nrm = (s: string) => flat(s).normalize("NFD").replace(/\p{M}/gu, "");

// shortcut: bölüm adı iki kalıpla (Büyük Harfli Ad + Mühendisliği/Science/..., küçük harfli tek sözcük + mühendisliği) aranır; liste/sözlük yok, yapay zekâ analizi bunu aşar.
const DEPT_CAP = /((?:\p{Lu}[\p{L}'’.]*\s+(?:(?:ve|and|&)\s+)?){1,3}(?:Mühendisliği|Mühendislik|Engineering|Science|Sciences|Bilimleri|Teknolojisi|Teknolojileri|Bölümü|Bölümleri|Fakültesi))/u;
const DEPT_LOWER = /(\p{Ll}+\s+mühendisliği)/u;

/** Eğitim cümlesinden bölüm/alan; bulunamazsa undefined. */
export function departmentOf(text: string): string | undefined {
  const m = DEPT_CAP.exec(text) ?? DEPT_LOWER.exec(text.replace(/İ/g, "i"));
  if (!m) return undefined;
  const d = cut(m[1].replace(/\s+(?:Bölümü|Bölümleri|Fakültesi)$/u, ""), TEXT_MAX).replace(/^(?:ve|and)\s+/i, "");
  return d.length >= 4 ? d : undefined;
}

const WORK_MODES: [string, RegExp][] = [
  ["Vardiyalı çalışma", /\b(vardiya\w*|shift work|rotating shifts?|night shifts?|weekend shifts?|24\/7 shifts?)\b/],
  ["Hibrit çalışma", /\b(hybrid|hibrit)\b/],
  ["Uzaktan çalışma", /\b(fully remote|remote[- ]first|100% remote|uzaktan calis\w*|remote work)\b/],
  ["Ofisten çalışma", /\b(on-?site|in[- ]office|ofisten calis\w*|ofiste calis\w*)\b/],
  ["Seyahat edebilme", /\b(seyahat engeli\w*|seyahat edebil\w*|willing to travel|travel(?:ling)? (?:up to )?\d+%|business travel|frequent travel)\b/],
];
// shortcut: bilinen sertifika kısaltmaları sabit liste (sözlükte olanlar beceri olarak kalır); bilinmeyenleri yalnız yapay zekâ analizi yakalar.
const CERTS = /\b(haccp|brc|ifs|fssc ?22000|iso ?\d{4,5}|pmp|prince2|cissp|cism|ceh|oscp|ccna|ccnp|ccie|cka|ckad|itil|istqb)\b/gi;
const LICENSE = /\b(?:([a-e]) ?sinifi ehliyet\w*|ehliyet\w*|driver'?s? licen[cs]e|driving licen[cs]e)\b/;

const certLabel = (raw: string): string => {
  const k = raw.toLowerCase().replace(/\s+/g, "");
  if (k.startsWith("iso")) return `ISO ${k.slice(3)}`;
  if (k.startsWith("fssc")) return "FSSC 22000";
  return k.toUpperCase();
};

/** İlan başlığından kısa meslek etiketi: parantez/köşeli parantez ve " - konum" gibi ekler atılır. */
export function occupationOf(title: string): string {
  const t = title.replace(/\([^)]*\)|\[[^\]]*\]/g, " ").split(/\s+[-–—|@]\s+/)[0];
  return cut(t, TEXT_MAX).replace(/[\s,;:/-]+$/, "") || cut(title, TEXT_MAX);
}

/** Mevcut hattan (splitSegments + extractSkills + yıl/eğitim/dil/alan/seviye) kural tabanlı analiz; her ilana verilebilir. */
export function rulesAnalysis(input: AnalysisInput): StoredAnalysis {
  const { title } = input;
  const desc = adDesc(input.description);
  const segs = splitSegments(desc);
  const rules = ruleInputsOf(title, desc, segs, input.source);
  const reqs: Requirement[] = [];
  const seen = new Set<string>();
  const add = (r: Requirement) => {
    const key = `${r.kind}|${flat(r.text)}`;
    if (seen.has(key)) return;
    seen.add(key);
    reqs.push({ ...r, text: cut(r.text, TEXT_MAX), quote: cut(r.quote, QUOTE_MAX) });
  };
  const body = segs.filter(live);

  // Düzey yazılı değilse ("Gıda Mühendisliği bölümünden mezun") bölüm adı geçen mezuniyet cümlesi lisans sayılır. Yalnız bu analizde; puanlamanın reqEdu'su (rules) değişmez.
  const eduSeg = rules.reqEdu !== null ? segs.find((s) => requiredEducation([s]) === rules.reqEdu) : segs.find((s) => isMust(s) && /(mezun|graduate|degree)/.test(nrm(s.text)) && departmentOf(s.text));
  const eduLevel = rules.reqEdu ?? 2;
  if (eduSeg) {
    const department = departmentOf(eduSeg.text);
    add({ kind: "education", text: department ? `${department} mezunu` : `${EDU_LEVELS[eduLevel]} mezunu`, quote: eduSeg.text, must: true, level: EDU_IDS[eduLevel], ...(department ? { department } : {}) });
  }
  if (rules.reqYears !== null) {
    const seg = segs.find((s) => requiredYears([s]) === rules.reqYears);
    if (seg) add({ kind: "experience", text: `${rules.reqYears}+ yıl deneyim`, quote: seg.text, must: true, years: Math.min(30, rules.reqYears) });
  }
  const langSeg = (id: string, as: "required" | "preferred") => segs.find((s) => requiredLanguages([{ ...s, kind: "required" }]).includes(id) && (as === "required" ? isMust(s) : !isMust(s)));
  for (const id of rules.reqLangs) {
    const seg = langSeg(id, "required");
    if (seg) add({ kind: "language", text: langLabel(id), quote: seg.text, must: true, lang: id });
  }
  for (const s of segs.filter((x) => !isMust(x))) for (const id of requiredLanguages([{ ...s, kind: "required" }])) if (!rules.reqLangs.includes(id)) add({ kind: "language", text: langLabel(id), quote: s.text, must: false, lang: id });

  const skillReqs: Requirement[] = [];
  const skillText = new Set<string>();
  const segOf = (id: number) => body.find((s) => findSkills(s.text).includes(id));
  const titleSkills = new Set(findSkills(title));
  for (const [ids, must] of [[rules.required, true], [rules.preferred, false]] as const)
    for (const id of ids.slice(0, MAX_SKILLS_PER_KIND)) {
      const quote = titleSkills.has(id) ? title : segOf(id)?.text;
      if (!quote) continue;
      skillText.add(flat(skillName(id)));
      skillReqs.push({ kind: "skill", text: skillName(id), quote, must, skillIds: [id] });
    }

  // Sertifika/belge ve çalışma biçimi: bölüm başlığına göre zorunlu/tercih; yan hak ve hukuki cümleler sayılmaz.
  for (const s of body) {
    for (const m of s.text.matchAll(CERTS)) {
      if (m[0] !== m[0].toUpperCase() && m[0].toLowerCase() !== "haccp") continue; // kısaltmalar büyük harfle yazılmalı
      const text = certLabel(m[0]);
      if (!skillText.has(flat(text))) add({ kind: "certificate", text, quote: s.text, must: isMust(s) });
    }
    const n = nrm(s.text);
    const lic = LICENSE.exec(n);
    if (lic) add({ kind: "license", text: lic[1] ? `${lic[1].toUpperCase()} sınıfı ehliyet` : "Ehliyet", quote: s.text, must: isMust(s) });
    for (const [text, re] of WORK_MODES) if (re.test(n)) add({ kind: "work_mode", text, quote: s.text, must: isMust(s) });
  }
  for (const r of skillReqs) add(r);

  const responsibilities = segs
    .filter((s) => s.section === "duties" && s.text.length >= 8)
    .slice(0, MAX_RESPONSIBILITIES)
    .map((s) => ({ text: cut(s.text, 160), quote: cut(s.text, QUOTE_MAX) }));

  const fields = detectFields(title, desc);
  return {
    requirements: reqs.slice(0, MAX_REQUIREMENTS),
    responsibilities,
    occupation: occupationOf(title),
    isSoftware: fields.length > 0,
    fields,
    seniority: resolveSeniority(title, desc).seniority,
    rules,
  };
}
