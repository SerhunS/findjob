// Uygunluk puanı v3 (kullanıcı × ilan): 100 üzerinden, kural tabanlı, açıklanabilir, yapay zekâ yok. Arayüz yüzde (%) gösterir.
// Dağılım (Weights): beceri ve istekler 35 + rol 15 + deneyim 15 + metin (BM25) 15 + koşullar 10 + tazelik/güven 10.
// "Beceri ve istekler" = ilanın her isteğinin (job_analysis; yoksa kural analizi) profile göre kapsaması (lib/score-req): zorunlu 2×, tercih 1×, bilinmeyen yarım.
// Saf fonksiyonlar: profil bağlamı istek başına bir kez kurulur (buildProfileCtx), ilanlar prepareJob ile hazırlanır, scoreJob puanlar.
import { bm25Scores, docOf, queryOf, type Doc, type Query } from "./bm25";
import { detectFields } from "./fields";
import { ANALYSIS_VERSION, adDesc, contentHash, flat, rulesAnalysis, type AnalysisSource, type Requirement, type StoredAnalysis } from "./job-analysis";
import { findSkills } from "./skills";
import { EDU_LEVELS, langId, langLabel, userEducationLevel } from "./score-parse";
import { coverage, evalRequirements, fmtNum, type ReqLine } from "./score-req";
import { COMPONENT_KEYS, DEFAULT_WEIGHTS, type Weights } from "./score-weights";
import { norm } from "./seniority";
import { expandFields, FIELDS, SENIORITY_IDS } from "./taxonomy";
import { terms } from "./tokens";

export type FactRow = { kind: string; data: unknown };
export type ScoreProfileInput = { seniority: string[]; profession?: string; fields: string[]; remoteOk: boolean; languages: string[] };
export type ProfileCtx = {
  seniority: string[];
  fields: string[];
  remoteOk: boolean;
  skills: Set<number>;
  pastFields: Set<string>;
  pastTitles: Set<string>[];
  userYears: number;
  yearsEstimated: boolean;
  eduLevel: number | null;
  /** Eğitim kayıtlarının bölüm/derece metinleri (istek değerlendirmesi: lib/score-req). */
  degrees: string[];
  langs: Set<string>;
  /** Tüm gerçeklerin düz metni (flat): sertifika/konum/diğer isteklerde metin eşleşmesi. */
  factsText: string;
  query: Query;
  weights: Weights;
};
/** Eski ad: sayfalar getScoreProfile'ın döndürdüğü bağlamı bu adla bilir. */
export type ScoreProfile = ProfileCtx;

/** Puanlanacak ham ilan. Tarih/kaynak/doğrulama alanları isteğe bağlı: yoksa tazelik ve güven nötr sayılır. */
export type ScoreJob = {
  id?: string;
  title: string;
  description?: string | null;
  fields: string[];
  seniority: string;
  remote: boolean | null;
  postedAt?: Date | null;
  firstSeenAt?: Date | null;
  closedAt?: Date | null;
  source?: string | null;
  verified?: boolean;
};

export type JobCtx = {
  id?: string;
  title: string;
  fields: string[];
  seniority: string;
  remote: boolean | null;
  closed: boolean;
  ageDays: number | null;
  verified: boolean;
  source: string;
  required: number[];
  preferred: number[];
  /** İlanın istekleri (analizden; analiz yoksa kural analizinden). */
  reqs: Requirement[];
  analysisSource: AnalysisSource;
  reqYears: number | null;
  reqEdu: number | null;
  reqLangs: string[];
  adLang: string | null;
  titleTerms: Set<string>;
  doc: Doc;
  textSim: number;
};

export type Components = Record<(typeof COMPONENT_KEYS)[number], number>;
export type Condition = { label: string; ok: boolean };
export type MatchResult = {
  /** 0–100, tek ondalık; arayüz yuvarlayıp %NN gösterir. */
  total0to100: number;
  /** Bileşen puanları (toplamı total0to100). */
  components: Components;
  matched: { required: string[]; preferred: string[] };
  missing: { required: string[]; preferred: string[] };
  experience: { requiredYears: number | null; userYears: number; estimated: boolean };
  conditions: Condition[];
  reasons: string[];
  /** Her istek için karşılıyor/eksik/bilinmiyor + neden. Kayıtlı puanda (user_job_score) yoktur; rapor ve firma dökümü canlı hesaplar. */
  requirements?: ReqLine[];
  /** "low": ilanda az istek bulundu (< 3) ya da analiz yalnız kuralla yapıldı. */
  confidence: "low" | "normal";
  confidenceNote?: string;
};
/** Eski ad. */
export type Score = MatchResult;

const FIELD_LABEL = new Map<string, string>(FIELDS.map((f) => [f.id, f.label]));
const LEVEL_LABEL: Record<string, string> = { intern: "Stajyer", new_grad: "Yeni mezun", junior: "Junior", mid: "Mid", senior: "Senior" };
// Seviye -> varsayılan yıl (deneyim kaydı yoksa kullanıcı yılı bundan tahmin edilir). shortcut: sabit tahmin.
const IMPLIED_YEARS: Record<string, number> = { intern: 0, new_grad: 0, junior: 1, mid: 3, senior: 6 };
const MAX_SENIORITY_DISTANCE = 2;

// İlgili alanlar: tam eşleşme yoksa yarım rol puanı.
const RELATED: Record<string, string[]> = {
  backend: ["fullstack", "devops", "data"],
  frontend: ["fullstack", "mobile"],
  fullstack: ["backend", "frontend", "mobile"],
  mobile: ["frontend", "fullstack"],
  devops: ["backend", "network", "security"],
  network: ["devops", "security", "it_support"],
  security: ["network", "devops"],
  data: ["backend"],
  embedded: [],
  qa: ["backend", "frontend", "fullstack"],
  game: ["mobile"],
  it_support: ["network"],
};

// Kaynak kalitesi (0–2). shortcut: sabit tablo; ATS kaynakları yapılandırılmış ve güncel, aracı siteler daha az güvenilir.
const SOURCE_QUALITY: Record<string, number> = { greenhouse: 2, lever: 2, ashby: 2, workable: 2, smartrecruiters: 2, recruitee: 2, teamtailor: 2, personio: 2, kariyer: 1.5, remotive: 1.5, remoteok: 1.5, arbeitnow: 1.5, manual: 1, jsearch: 1, linkedin: 1, apify: 1 };
const UNKNOWN_SOURCE = 0.8;
// Tazelik/güven içi paylar (10 üzerinden): tazelik 6 + doğrulanmış firma 2 + kaynak 2.
const FRESH_PART = 6;
const VERIFIED_PART = 2;

const round1 = (n: number) => Math.round(n * 10) / 10;
const GENERIC_TITLE = new Set(["engineer", "developer", "muhendis", "muhendisi", "gelistirici", "uzman", "uzmani", "specialist", "senior", "junior", "intern", "stajyer", "stajyeri", "jr", "sr", "lead", "mid", "yeni", "mezun", "staj", "yazilim", "software"]);
const titleTerms = (t: string) => new Set(terms(t).filter((x) => !GENERIC_TITLE.has(x)));

// ---- Profil bağlamı ----
type Obj = Record<string, unknown>;
const strs = (v: unknown): string[] => (typeof v === "string" ? [v] : Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const data = (f: FactRow): Obj => (f.data && typeof f.data === "object" ? (f.data as Obj) : {});

/** "YYYY-MM" -> ay sayısı; geçersizse null. */
const monthIdx = (s: string): number | null => {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(s);
  return m ? Number(m[1]) * 12 + Number(m[2]) - 1 : null;
};

/** Deneyim kayıtlarından yıl: çakışan aylar bir kez sayılır; yalnız stajla dolu aylar 0,5. Bitişi boş kayıt "şimdi"ye kadar sürer. */
export function experienceYears(facts: FactRow[], now: Date): number {
  const nowIdx = now.getFullYear() * 12 + now.getMonth();
  const ivs: { s: number; e: number; w: number }[] = [];
  for (const f of facts) {
    if (f.kind !== "experience") continue;
    const d = data(f);
    const s = monthIdx(strs(d.start)[0] ?? "");
    if (s === null) continue;
    const e = Math.min(nowIdx, monthIdx(strs(d.end)[0] ?? "") ?? nowIdx) + 1; // bitiş ayı dahil
    if (e <= s) continue;
    ivs.push({ s, e, w: /\b(intern\w*|staj\w*)\b/.test(norm(strs(d.title).join(" "))) ? 0.5 : 1 });
  }
  const cuts = [...new Set(ivs.flatMap((i) => [i.s, i.e]))].sort((a, b) => a - b);
  let months = 0;
  for (let k = 0; k + 1 < cuts.length; k++) {
    const w = Math.max(0, ...ivs.filter((i) => i.s <= cuts[k] && i.e >= cuts[k + 1]).map((i) => i.w));
    months += w * (cuts[k + 1] - cuts[k]);
  }
  return months / 12;
}

/** Profil + gerçeklerden tek seferlik bağlam. */
export function buildProfileCtx(p: ScoreProfileInput, facts: FactRow[], weights: Weights = DEFAULT_WEIGHTS, now = new Date()): ProfileCtx {
  const skills = new Set<number>();
  const text: string[] = [];
  const titles: string[] = [];
  const langs = new Set<string>();
  let edu: number | null = null;
  const degrees: string[] = [];
  for (const f of facts) {
    const d = data(f);
    // Beceri kaynağı yalnız açık beceri: beceri kaydı öğeleri ve teknoloji listeleri (listed); deneyim/proje/sertifika metninde birebir terim ya da eşanlamlısı (said).
    // Özet, eğitim ve beceri grubu adı yalnız metin benzerliğine (BM25) girer; "ilgili sözcükten çıkarım" yapılmaz.
    const own: string[] = [];
    const listed: string[] = [];
    const said: string[] = [];
    if (f.kind === "skill") listed.push(...strs(d.items));
    else if (f.kind === "experience") {
      said.push(...strs(d.title), ...strs(d.bullets));
      listed.push(...strs(d.tech));
      titles.push(...strs(d.title));
    } else if (f.kind === "project") {
      said.push(...strs(d.name), ...strs(d.description), ...strs(d.bullets));
      listed.push(...strs(d.tech));
    } else if (f.kind === "summary") own.push(...strs(d.text));
    else if (f.kind === "contact") titles.push(...strs(d.headline));
    else if (f.kind === "certificate") said.push(...strs(d.name));
    else if (f.kind === "education") {
      own.push(...strs(d.degree), ...strs(d.note));
      degrees.push(...strs(d.degree).filter((x) => x.trim()));
      const lv = userEducationLevel(strs(d.degree).join(" "), strs(d.school).join(" "));
      if (lv !== null) edu = Math.max(edu ?? 0, lv);
    } else if (f.kind === "language") {
      const id = langId(strs(d.name).join(" "));
      if (id) langs.add(id);
    }
    if (f.kind === "skill") own.push(...strs(d.category));
    for (const s of listed) for (const id of findSkills(s, { loose: true })) skills.add(id);
    for (const s of said) for (const id of findSkills(s)) skills.add(id);
    text.push(...own, ...listed, ...said);
  }
  for (const l of p.languages) {
    const id = langId(l);
    if (id) langs.add(id);
  }
  // Profilde dil yoksa Türkçe/İngilizce varsayılır.
  if (!langs.size) ["tr", "en"].forEach((l) => langs.add(l));
  const hasExp = facts.some((f) => f.kind === "experience");
  const years = hasExp ? experienceYears(facts, now) : Math.max(0, ...p.seniority.map((s) => IMPLIED_YEARS[s] ?? 0));
  const pastFields = new Set(titles.flatMap((t) => detectFields(t)));
  return {
    seniority: p.seniority,
    fields: expandFields(p), // "Tüm alanlar" mesleğin somut alanlarına açılır
    remoteOk: p.remoteOk,
    skills,
    pastFields,
    pastTitles: titles.map(titleTerms).filter((s) => s.size),
    userYears: years,
    yearsEstimated: !hasExp,
    eduLevel: edu,
    degrees,
    langs,
    factsText: flat(text.join(" ")),
    query: queryOf(text.join("\n")),
    weights,
  };
}

// ---- İlan bağlamı ----
/** Saklı analiz satırı (lib/job-analysis-db LoadedAnalysis ile aynı biçim). */
export type StoredLike = { version: number; source: AnalysisSource; contentHash: string; data: StoredAnalysis };

/**
 * Tek ilan bağlamı. Saklı analiz güncelse (sürüm + içerik özeti tutuyor) ondan, yoksa kural analizinden (rulesAnalysis) kurulur: puanlamanın tek yolu.
 * Kural analizi saklı kural analiziyle birebir aynıdır, bu yüzden sonuç saklı/canlı fark etmez.
 */
export function prepareJob(j: ScoreJob, now = new Date(), stored?: StoredLike): JobCtx {
  if (stored && stored.version === ANALYSIS_VERSION && stored.contentHash === contentHash(j.title, j.description)) return buildCtx(j, stored.data, stored.source, now);
  return buildCtx(j, rulesAnalysis({ title: j.title, description: j.description ?? null, source: j.source ?? "" }), "rules", now);
}

/** Saklı ilan analizinden (lib/job-analysis-db) bağlam: ilan metni yeniden ayrıştırılmaz; yalnız BM25 belgesi için metin kullanılır. Kural analizinde prepareJob ile birebir aynıdır. */
export function jobCtxFromAnalysis(j: ScoreJob, a: StoredAnalysis, now = new Date(), source: AnalysisSource = "rules"): JobCtx {
  return buildCtx(j, a, source, now);
}

const NO_ANALYSIS: StoredAnalysis = { requirements: [], responsibilities: [], occupation: "", isSoftware: false, fields: [], seniority: "unknown", rules: { required: [], preferred: [], reqYears: null, reqEdu: null, reqLangs: [], adLang: null } };
/** Yalnız BM25 karşılaştırma kümesi için: ilan metni ayrıştırılmaz, istek yoktur (puanlanmayacak ilanlar). */
export const textOnlyCtx = (j: ScoreJob, now = new Date()): JobCtx => buildCtx(j, NO_ANALYSIS, "rules", now);

const skillIdsOf = (reqs: Requirement[], must: boolean) => [...new Set(reqs.filter((r) => r.kind === "skill" && r.must === must).flatMap((r) => r.skillIds ?? []))];

function buildCtx(j: ScoreJob, a: StoredAnalysis, source: AnalysisSource, now: Date): JobCtx {
  const r = a.rules;
  const full = `${j.title}\n${adDesc(j.description)}`;
  const when = j.postedAt ?? j.firstSeenAt;
  // Yapay zekâ analizinde beceri/yıl bilgisi isteklerden okunur (kural girdileri yalnız yedek); kural analizinde ruleInputs aynen.
  const ai = source === "ai";
  const required = ai ? skillIdsOf(a.requirements, true) : [...r.required];
  const years = ai ? Math.max(0, ...a.requirements.filter((x) => x.kind === "experience" && x.must).map((x) => x.years ?? 0)) : 0;
  return {
    id: j.id,
    title: j.title,
    fields: j.fields,
    seniority: j.seniority,
    remote: j.remote,
    closed: !!j.closedAt,
    ageDays: when ? Math.max(0, (now.getTime() - when.getTime()) / 86_400_000) : null,
    verified: !!j.verified,
    source: (j.source ?? "").split(":")[0],
    required,
    preferred: ai ? skillIdsOf(a.requirements, false).filter((i) => !required.includes(i)) : [...r.preferred],
    reqs: a.requirements,
    analysisSource: source,
    reqYears: r.reqYears ?? (years > 0 ? years : null),
    reqEdu: r.reqEdu,
    reqLangs: [...r.reqLangs],
    adLang: r.adLang,
    titleTerms: titleTerms(j.title),
    doc: docOf(full),
    textSim: 0,
  };
}

/** Küme içi BM25 normalleştirmesini uygular (JobCtx.textSim). */
export function applyTextScores(p: ProfileCtx, jobs: JobCtx[]): void {
  const sims = bm25Scores(p.query, jobs.map((j) => j.doc));
  jobs.forEach((j, i) => (j.textSim = sims[i]));
}

// ---- Bileşenler ----
const distance = (user: string[], job: string): number | null => {
  const at = SENIORITY_IDS.indexOf(job as never);
  if (at < 0) return null;
  const ds = user.map((s) => SENIORITY_IDS.indexOf(s as never)).filter((i) => i >= 0).map((i) => Math.abs(i - at));
  return ds.length ? Math.min(...ds) : null;
};

/** Kesin eleme nedeni (puan yok): ilan kapalı ya da seviye uzaklığı > 2. */
export function excludedReason(p: ProfileCtx, j: JobCtx): "closed" | "seniority" | null {
  if (j.closed) return "closed";
  const d = distance(p.seniority, j.seniority);
  return d !== null && d > MAX_SENIORITY_DISTANCE ? "seniority" : null;
}

const label = (ids: string[]) => ids.map((x) => FIELD_LABEL.get(x) ?? x).join(" / ");

function roleFrac(p: ProfileCtx, j: JobCtx): { n: number; reason?: string } {
  const overlap = j.titleTerms.size ? Math.max(0, ...p.pastTitles.map((t) => [...j.titleTerms].filter((x) => t.has(x)).length / j.titleTerms.size)) : 0;
  let base = 0;
  let reason: string | undefined;
  // p.fields somut alanlardır ("Tüm alanlar" buildProfileCtx'te mesleğin alanlarına açıldı): ilanın alanı kesişiyorsa tam; alanı boş (gıda/makine/bakım) ilan 0.
  const hit = j.fields.filter((f) => p.fields.includes(f));
  const near = j.fields.filter((f) => p.fields.some((pf) => RELATED[pf]?.includes(f)));
  const past = j.fields.filter((f) => p.pastFields.has(f));
  if (hit.length) [base, reason] = [1, `${label(hit)} ✓`];
  else if (past.length) [base, reason] = [0.8, `${label(past)} (geçmiş deneyim)`];
  else if (near.length) [base, reason] = [0.5, `${label(near)} (ilgili alan)`];
  const n = Math.min(1, Math.max(base, 0.8 * overlap) + 0.2 * overlap);
  if (!reason && overlap >= 0.5) reason = "Geçmiş unvanlara benzer";
  return { n, reason };
}

function experienceFrac(p: ProfileCtx, j: JobCtx): { n: number; reason?: string } {
  const ry = j.reqYears;
  if (ry && ry > 0) {
    const ratio = p.userYears / ry;
    let n = Math.sqrt(Math.min(1, ratio));
    if (ratio > 2) n *= Math.max(0.7, 1 - 0.1 * (ratio - 2)); // fazla deneyim: hafif ceza
    return { n, reason: `Deneyim ${fmtScore(round1(p.userYears))}/${ry} yıl` };
  }
  const d = distance(p.seniority, j.seniority);
  if (d === null) return { n: 0.7, reason: "Seviye belirsiz" };
  // Yıl istenmediğinde seviye uzaklığı: 0 -> tam, 1 -> yarı, 2 -> 0 (3 ve üstü zaten elenir).
  const n = d === 0 ? 1 : d === 1 ? 0.5 : 0;
  return { n, reason: `${LEVEL_LABEL[j.seniority]}${d === 0 ? " ✓" : " (yakın seviye)"}` };
}

const MIN_SKILLS_FOR_FULL = 3;
/** Tanınan beceri sayısına güven çarpanı: 1 -> 0,6; 2 -> 0,8; 3 ve üstü -> 1. */
export const skillConfidence = (found: number): number => Math.min(1, 1 - 0.2 * (MIN_SKILLS_FOR_FULL - Math.max(1, found)));

/** Beceri ve istekler bileşeni (0–1): isteklerin kapsaması. İstek yoksa nötr (0,5); 3'ten az istekte güven çarpanı (SORUNLAR S-4: tek ortak istek tam puan vermez). */
function requirementsFrac(p: ProfileCtx, lines: ReqLine[]): number {
  const c = coverage(lines, p.weights.requiredBoost);
  return c === null ? 0.5 : c * skillConfidence(lines.length);
}

type SkillLists = { matched: { required: string[]; preferred: string[] }; missing: { required: string[]; preferred: string[] } };
/** Beceri isteklerinin var/eksik listeleri (rapor, CV uyarlama): onay listesiyle aynı satırlardan. */
function skillLists(lines: ReqLine[]): SkillLists {
  const out: SkillLists = { matched: { required: [], preferred: [] }, missing: { required: [], preferred: [] } };
  for (const l of lines) {
    if (l.kind !== "skill" || l.status === "unknown") continue;
    const list = out[l.status === "ok" ? "matched" : "missing"][l.must ? "required" : "preferred"];
    if (!list.includes(l.text)) list.push(l.text);
  }
  return out;
}

function conditionsOf(p: ProfileCtx, j: JobCtx): { work: Condition[]; lang: Condition[]; edu: Condition[] } {
  const work: Condition[] = j.remote ? [{ label: "Uzaktan çalışma", ok: p.remoteOk }] : [];
  const langIds = [...new Set([...j.reqLangs, ...(j.adLang ? [j.adLang] : [])])];
  const lang = langIds.map((id) => ({ label: `Dil: ${langLabel(id)}`, ok: p.langs.has(id) }));
  const edu: Condition[] = j.reqEdu !== null && p.eduLevel !== null ? [{ label: `Eğitim: ${EDU_LEVELS[j.reqEdu]}`, ok: p.eduLevel >= j.reqEdu }] : [];
  return { work, lang, edu };
}
// Koşul grupları 10 üzerinden: çalışma şekli 4, dil 3, eğitim 3. İlanda bilgi yoksa (koşul yok) grup tam puan alır.
const COND_SHARE = { work: 0.4, lang: 0.3, edu: 0.3 };
const frac = (cs: Condition[]) => (cs.length ? cs.filter((c) => c.ok).length / cs.length : 1);

function freshnessFrac(p: ProfileCtx, j: JobCtx): number {
  const fresh = j.ageDays === null ? 0.5 : Math.pow(0.5, j.ageDays / p.weights.halfLifeDays);
  const src = SOURCE_QUALITY[j.source] ?? UNKNOWN_SOURCE;
  return (FRESH_PART * fresh + (j.verified ? VERIFIED_PART : 0) + src) / 10;
}

// Rol 0 olan ilanın en çok alabileceği toplam (100 üzerinden = arayüzde 4/10).
const ROLE_MISS_CAP = 40;
const SHOWN = 3;
const LOW_FEW = "İlanda az istek bulundu, puan kesin değil";
const LOW_RULES = "İlan henüz ayrıntılı okunmadı (kural analizi), puan kesin değil";
const MIN_REQS = 3;

type Evaluated = { fr: Components; result: MatchResult };

function evaluate(p: ProfileCtx, j: JobCtx): Evaluated | null {
  if (excludedReason(p, j)) return null;
  const w = p.weights;
  const role = roleFrac(p, j);
  const exp = experienceFrac(p, j);
  const lines = evalRequirements(p, j.reqs);
  const sk = skillLists(lines);
  const c = conditionsOf(p, j);
  const fr: Components = {
    skills: requirementsFrac(p, lines),
    role: role.n,
    experience: exp.n,
    text: j.textSim,
    conditions: COND_SHARE.work * frac(c.work) + COND_SHARE.lang * frac(c.lang) + COND_SHARE.edu * frac(c.edu),
    freshness: freshnessFrac(p, j),
  };
  const sum = COMPONENT_KEYS.reduce((s, k) => s + w[k], 0);
  const raw = Object.fromEntries(COMPONENT_KEYS.map((k) => [k, (fr[k] * w[k] * 100) / sum])) as Components;
  const rawTotal = COMPONENT_KEYS.reduce((s, k) => s + raw[k], 0);
  // Alan/rol uyumu hiç yoksa (rol 0) diğer bileşenler ilanı yukarı taşıyamaz: toplam ROLE_MISS_CAP'i geçmez, bileşenler orantılı küçülür (toplam yine bileşenlerin toplamıdır).
  const roleMiss = w.role > 0 && fr.role === 0;
  const k = roleMiss && rawTotal > ROLE_MISS_CAP ? ROLE_MISS_CAP / rawTotal : 1;
  const components = Object.fromEntries(COMPONENT_KEYS.map((key) => [key, round1(raw[key] * k)])) as Components;
  const total = Math.min(100, round1(rawTotal * k));
  const matchedAll = [...sk.matched.required, ...sk.matched.preferred];
  const few = lines.length < MIN_REQS;
  const conditions = [...c.work, ...c.lang, ...c.edu];
  const reasons = [
    role.reason,
    exp.reason,
    matchedAll.length ? `${matchedAll.length} beceri eşleşti: ${matchedAll.slice(0, SHOWN).join(", ")}${matchedAll.length > SHOWN ? "…" : ""}` : undefined,
    ...conditions.filter((x) => x.ok && (x.label === "Uzaktan çalışma" || x.label.startsWith("Dil:"))).map((x) => (x.label === "Uzaktan çalışma" ? "Uzaktan ✓" : "Dil ✓")),
    ...conditions.filter((x) => !x.ok).map((x) => `${x.label} ✗`),
    k < 1 ? "Alan uyumu yok" : undefined,
    j.verified ? "Doğrulandı ✓" : undefined,
  ].filter((x): x is string => !!x);
  return {
    fr,
    result: {
      total0to100: total,
      components,
      matched: sk.matched,
      missing: sk.missing,
      experience: { requiredYears: j.reqYears, userYears: round1(p.userYears), estimated: p.yearsEstimated },
      conditions,
      reasons: [...new Set(reasons)],
      requirements: lines,
      confidence: few || j.analysisSource === "rules" ? "low" : "normal",
      ...(few ? { confidenceNote: LOW_FEW } : j.analysisSource === "rules" ? { confidenceNote: LOW_RULES } : {}),
    },
  };
}

/** Tek ilan puanı; kesin elemede null (kapalı ilan, seviye uzaklığı > 2). Metin puanı için önce applyTextScores gerekir (yoksa 0). */
export function scoreJob(p: ProfileCtx, j: JobCtx): MatchResult | null {
  return evaluate(p, j)?.result ?? null;
}

/** Ham ilan kümesini hazırlar, küme içi BM25'i uygular ve puanlar (girdi sırasıyla). */
export function scoreJobs(p: ProfileCtx, jobs: ScoreJob[], now = new Date(), analyses?: Map<string, StoredLike>): (MatchResult | null)[] {
  const ctxs = jobs.map((j) => prepareJob(j, now, j.id ? analyses?.get(j.id) : undefined));
  applyTextScores(p, ctxs);
  return ctxs.map((c) => scoreJob(p, c));
}

/** score: 0–100 (yüzde). */
export type FirmScore = { score: number; reasons: string[]; bestJobId?: string; /** İlan kimlikleri, en uygun önce; elenenler sonda. */ order?: string[] };

/** Firma puanı, ilan puanları hazırken: en yüksek ilan puanı (aynı puan /ilanlar'daki ilan rozetidir), doğrulandıysa +5 (üst sınır 100). Hepsi elenmişse null. `rs` ortak (tüm aday ilanlar üstünden) BM25 ile hesaplanmış olmalıdır. */
export function firmFromScored(jobs: { id: string }[], rs: (MatchResult | null)[], verified: boolean): FirmScore | null {
  const ranked = jobs.map((j, i) => ({ j, r: rs[i] })).filter((x): x is { j: { id: string }; r: MatchResult } => !!x.r);
  if (!ranked.length) return null;
  const sorted = [...ranked].sort((a, b) => b.r.total0to100 - a.r.total0to100); // kararlı: eşitlikte girdi sırası (en yeni önce)
  const best = sorted[0];
  const order = [...sorted.map((x) => x.j.id), ...jobs.filter((_, i) => !rs[i]).map((j) => j.id)];
  return { score: Math.min(100, Math.round(best.r.total0to100 + (verified ? 5 : 0))), reasons: verified ? [...best.r.reasons, "Doğrulandı ✓"] : best.r.reasons, bestJobId: best.j.id, order };
}

/** İlansız firma: yalnız ad + kanıt metninden rol/beceri (en çok %70); eşleşme yoksa null. */
export function scoreFirmWithoutJobs(p: ProfileCtx, o: { verified: boolean; name: string; evidence?: string | null }): FirmScore | null {
  // shortcut: ilansız firmada ad/kanıt metni zayıf sinyal; seviye, koşul, tazelik, metin puanı sayılmaz (en çok %70).
  const ctx = prepareJob({ title: o.name, description: o.evidence, fields: detectFields(o.name), seniority: "unknown", remote: null });
  const ev = evaluate(p, ctx);
  if (!ev) return null;
  const matched = ev.result.matched.required.length + ev.result.matched.preferred.length;
  const n = 70 * (0.6 * ev.fr.role + 0.4 * (matched ? ev.fr.skills : 0));
  if (n < 0.5) return null;
  return { score: Math.min(100, Math.round(n + (o.verified ? 5 : 0))), reasons: ev.result.reasons.filter((r) => !/^(Dil|Seviye|Deneyim|Alan uyumu)/.test(r)) };
}

/** Tek başına firma puanı: ilanlar kendi aralarında BM25'lenir (sayfalar ortak kümeyle firmFromScored kullanır). İlansız firma: scoreFirmWithoutJobs. */
export function scoreFirm(p: ProfileCtx, jobs: (ScoreJob & { id: string })[], o: { verified: boolean; name: string; evidence?: string | null }): FirmScore | null {
  return jobs.length ? firmFromScored(jobs, scoreJobs(p, jobs), o.verified) : scoreFirmWithoutJobs(p, o);
}

/** "8,5" (Türkçe ondalık); tam sayıda ondalık yok. */
export const fmtScore = fmtNum;
/** Puan yüzdesi: "%78". */
export const fmtPct = (n: number) => `%${Math.round(n)}`;

/** Bir ilanın isteklerini profile göre değerlendirir (puan hesaplamadan; firma dökümü). */
export const requirementLines = (p: ProfileCtx, j: ScoreJob, stored?: StoredLike, now = new Date()): ReqLine[] => evalRequirements(p, prepareJob(j, now, stored).reqs);
