// job-analysis: ilan metni -> gereksinimler (alıntılı), sorumluluklar, meslek, alan, seviye. Ayrıntı: README.md, docs/AI-SKILLS.md.
// Model çıktısı güvenilmez: alıntısı ilan metninde bulunmayan her öğe atılır; kural tabanlı analiz (lib/job-analysis) her zaman yedektir.
import { ANALYSIS_VERSION, DESC_CAP, EDU_IDS, MAX_REQUIREMENTS, MAX_RESPONSIBILITIES, QUOTE_MAX, REQ_KINDS, TEXT_MAX, TRIVIAL_CHARS, cut, flat, haystackOf, occupationOf, quoteFound, rulesAnalysis, type AnalysisInput, type EduId, type JobAnalysis, type Requirement, type RequirementKind, type Responsibility } from "../../../job-analysis";
import { isNonSoftwareEngineering } from "../../../fields";
import { langId } from "../../../score-parse";
import { findSkills } from "../../../skills";
import { FIELD_IDS, SENIORITY_IDS, type Field, type JobSeniority } from "../../../taxonomy";
import { runSkill, type RunOpts, type Skill } from "../../skill";
import { SYSTEM } from "./prompt";

export const VERSION = ANALYSIS_VERSION; // istem/şema ile kural analizi tek sürümde; biri değişince ikisi de yeniden üretilir
const MAX_FIELDS = 3;
const ENUM_EDU = new Set<string>(EDU_IDS);
const ENUM_KIND = new Set<string>(REQ_KINDS);
const ENUM_SENIORITY = new Set<string>([...SENIORITY_IDS, "unknown"]);
const FIELD_SET = new Set<string>(FIELD_IDS);

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Raw) : null);
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/** Ham JSON -> gevşek şema denetimi (tür/zarf); içerik doğrulaması validate'te. */
function parse(raw: unknown): JobAnalysis | null {
  const o = obj(raw);
  if (!o || !Array.isArray(o.requirements) || typeof o.occupation !== "string") return null;
  return o as unknown as JobAnalysis;
}

/** Model çıktısını doğrular: alıntısı ilanda olmayan şart/görev atılır; yıl 0–30; alanlar geçerli kimlik; beceriler sözlüğe bağlanır. Önemsiz olmayan ilanda hiç geçerli şart kalmadıysa null. */
export function validateAnalysis(out: JobAnalysis, input: AnalysisInput): JobAnalysis | null {
  const hay = haystackOf(input.title, input.description);
  const seen = new Set<string>();
  const requirements: Requirement[] = [];
  for (const it of (out.requirements as unknown[]).slice(0, MAX_REQUIREMENTS * 2)) {
    const r = obj(it);
    if (!r || requirements.length >= MAX_REQUIREMENTS) continue;
    const kind = str(r.kind);
    const text = cut(str(r.text), TEXT_MAX);
    const quote = cut(str(r.quote), QUOTE_MAX);
    if (!ENUM_KIND.has(kind) || !text || !quoteFound(hay, quote)) continue;
    const key = `${kind}|${flat(text)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const q: Requirement = { kind: kind as RequirementKind, text, quote, must: r.must !== false };
    if (kind === "experience" && typeof r.years === "number" && Number.isFinite(r.years)) q.years = Math.min(30, Math.max(0, Math.round(r.years)));
    if (kind === "education") {
      if (ENUM_EDU.has(str(r.level))) q.level = str(r.level) as EduId;
      const dep = cut(str(r.department), TEXT_MAX);
      if (dep) q.department = dep;
    }
    if (kind === "language") {
      const l = str(r.lang) || text;
      q.lang = langId(l) ?? (cut(l, 20).toLowerCase() || undefined);
    }
    if (kind === "skill") {
      const ids = findSkills(text, { loose: true });
      if (ids.length) q.skillIds = ids;
    }
    requirements.push(q);
  }
  const responsibilities: Responsibility[] = [];
  for (const it of Array.isArray(out.responsibilities) ? (out.responsibilities as unknown[]) : []) {
    const r = obj(it);
    const text = cut(str(r?.text), 160);
    const quote = cut(str(r?.quote), QUOTE_MAX);
    if (r && text && quoteFound(hay, quote) && responsibilities.length < MAX_RESPONSIBILITIES) responsibilities.push({ text, quote });
  }
  if (!requirements.length && (input.description ?? "").trim().length >= TRIVIAL_CHARS) return null;
  const fields = [...new Set((Array.isArray(out.fields) ? (out.fields as unknown[]) : []).filter((f): f is Field => typeof f === "string" && FIELD_SET.has(f)))].slice(0, MAX_FIELDS);
  const occupation = cut(str(out.occupation), TEXT_MAX) || occupationOf(input.title);
  // Yazılım/BT rolü ancak 12 alandan birine uyuyorsa ve meslek etiketi/unvan yazılım dışı mühendislik adı taşımıyorsa ("Elektrik Elektronik Mühendisi"); listeler bu bayrakla meslek dışı ilanı eler (lib/job-query professionGuard).
  const isSoftware = out.isSoftware === true && fields.length > 0 && !isNonSoftwareEngineering(occupation) && !isNonSoftwareEngineering(input.title);
  const sector = cut(str(out.sector), 60);
  return {
    requirements,
    responsibilities,
    occupation,
    isSoftware,
    fields: isSoftware ? fields : [],
    seniority: (ENUM_SENIORITY.has(str(out.seniority)) ? str(out.seniority) : "unknown") as JobSeniority,
    ...(sector ? { sector } : {}),
  };
}

const core = (input: AnalysisInput): JobAnalysis => {
  const { rules: _rules, ...a } = rulesAnalysis(input); // eslint-disable-line @typescript-eslint/no-unused-vars
  return a;
};

export const jobAnalysis: Skill<AnalysisInput, JobAnalysis> = {
  name: "job-analysis",
  version: VERSION,
  purpose: "İlan metninden alıntılı gereksinimler, sorumluluklar, meslek, alan ve seviye çıkarır.",
  settings: { temperature: 0, json: true, timeoutMs: 25_000, maxInputChars: 14_000 },
  buildPrompt: (i) => ({
    system: SYSTEM,
    user: `Başlık: ${i.title}\nFirma: ${i.company ?? ""}\nKaynak: ${i.source}\n\nİlan metni:\n${(i.description ?? "").slice(0, DESC_CAP)}`,
  }),
  parse,
  validate: validateAnalysis,
  fallback: core,
  fixture: core, // AI_FIXTURES=1: kural analizinden türetilir (ağsız, deterministik)
};

/** Tek ilan: AI (ya da fixture/yedek) analizi; kaynak "ai" yalnız doğrulanmış model çıktısıdır. */
export async function analyseJob(input: AnalysisInput, opts: RunOpts = {}) {
  return runSkill(jobAnalysis, input, opts);
}
