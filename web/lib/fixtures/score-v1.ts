// DONDURULMUŞ KOPYA: V4 öncesi puanlayıcı (v1). Yalnızca eval testi (lib/score-eval.test.ts) karşılaştırma tabanı olarak kullanır; üretimde import edilmez.
// 0–10 uygunluk puanı (kullanıcı × ilan). Saf fonksiyonlar: veritabanı yok, testli.
// Dağılım: alan 4 + seviye 2 + beceri 3 + uzaktan/dil 1.
import { detectFields } from "../fields";
import { norm } from "../seniority";
import { ALL_ENGINEERING, FIELDS, SENIORITY_IDS } from "../taxonomy";

export type ScoreProfile = { seniority: string[]; fields: string[]; remoteOk: boolean; languages: string[]; skills: string[] };
export type ScoreJob = { title: string; description?: string | null; fields: string[]; seniority: string; remote: boolean | null };
export type Score = { score: number; reasons: string[]; parts: { field: number; seniority: number; skills: number; extra: number } };

const FIELD_LABEL = new Map<string, string>(FIELDS.map((f) => [f.id, f.label]));
const LEVEL_LABEL: Record<string, string> = { intern: "Stajyer", new_grad: "Yeni mezun", junior: "Junior", mid: "Mid", senior: "Senior" };

// İlgili alanlar: tam eşleşme yoksa yarım puan (2/4).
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

const round1 = (n: number) => Math.round(n * 10) / 10;

function fieldScore(p: ScoreProfile, j: ScoreJob): { n: number; reason?: string } {
  const label = (ids: string[]) => ids.map((x) => FIELD_LABEL.get(x) ?? x).join(" / ");
  if (p.fields.includes(ALL_ENGINEERING)) {
    // all_engineering: alanı olan her ilan ve mühendislik unvanı tam eşleşir (toplayıcı yalnız teknik/mühendislik ilanı saklar).
    return j.fields.length || /(engineer|muhendis)/.test(norm(j.title)) ? { n: 4, reason: "Mühendislik ✓" } : { n: 0 };
  }
  const hit = j.fields.filter((f) => p.fields.includes(f));
  if (hit.length) return { n: 4, reason: `${label(hit)} ✓` };
  const near = j.fields.filter((f) => p.fields.some((pf) => RELATED[pf]?.includes(f)));
  return near.length ? { n: 2, reason: `${label(near)} (ilgili alan)` } : { n: 0 };
}

function seniorityScore(p: ScoreProfile, j: ScoreJob): { n: number; reason?: string } {
  if (!SENIORITY_IDS.includes(j.seniority as never)) return { n: 1, reason: "Seviye belirsiz" };
  if (p.seniority.includes(j.seniority)) return { n: 2, reason: `${LEVEL_LABEL[j.seniority]} ✓` };
  const at = SENIORITY_IDS.indexOf(j.seniority as never);
  const near = p.seniority.some((s) => Math.abs(SENIORITY_IDS.indexOf(s as never) - at) === 1);
  return near ? { n: 1, reason: `${LEVEL_LABEL[j.seniority]} (yakın seviye)` } : { n: 0 };
}

/** Terim eşlemesi için: küçük harf, aksansız, noktalama boşluk (c++ / c# / node.js korunur). */
const flat = (s: string) => ` ${norm(s).replace(/[^a-z0-9+#.]+/g, " ").replace(/\.(?=\s|$)/g, "")} `;

/** Yalnız tam sözcük/öbek eşleşir: "go" "good"da, "java" "javascript"te eşleşmez. */
export const hasTerm = (haystack: string, term: string): boolean => {
  const t = flat(term).trim();
  return !!t && haystack.includes(` ${t} `);
};

// Deneyim/proje metninden terim çıkarmak için küçük sözlük (beceri kaydı yoksa da işe yarar).
// shortcut: sabit teknoloji sözlüğü; kapsamı sınırlı, listeye ekleyerek genişler.
const TECH = [
  "python", "java", "javascript", "typescript", "c#", "c++", "golang", "php", "ruby", "kotlin", "swift", "rust", "sql", "react", "angular", "vue", "next.js", "node.js", "spring", "django", "flask", "laravel",
  ".net", "docker", "kubernetes", "aws", "azure", "gcp", "linux", "git", "ci/cd", "terraform", "ansible", "postgresql", "mysql", "mongodb", "redis", "kafka", "rabbitmq", "graphql", "rest", "flutter",
  "react native", "android", "ios", "pytorch", "tensorflow", "pandas", "numpy", "nlp", "machine learning", "cisco", "ccna", "vlan", "tcp/ip", "bgp", "ospf", "wireshark", "selenium", "cypress", "jest", "junit",
  "pos", "crm", "api", "arduino", "stm32", "fpga", "verilog", "vhdl", "unity", "unreal", "figma", "tailwind", "html", "css",
];

type FactRow = { kind: string; data: unknown };
const strs = (v: unknown): string[] => (typeof v === "string" ? [v] : Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

/** Kullanıcının gerçeklerinden tekil beceri terimleri: beceri kayıtları + deneyim/proje metnindeki bilinen teknolojiler. */
export function skillTerms(facts: FactRow[]): string[] {
  const out = new Map<string, string>(); // düzleştirilmiş -> görünen ad
  const add = (s: string) => {
    const k = flat(s).trim();
    if (k && k.length <= 40 && !out.has(k)) out.set(k, s.trim());
  };
  let text = "";
  for (const f of facts) {
    const d = (f.data && typeof f.data === "object" ? f.data : {}) as Record<string, unknown>;
    if (f.kind === "skill") strs(d.items).forEach(add);
    else if (f.kind === "experience") text += ` ${strs(d.title).join(" ")} ${strs(d.bullets).join(" ")}`;
    else if (f.kind === "project") text += ` ${strs(d.name).join(" ")} ${strs(d.description).join(" ")}`;
  }
  const h = flat(text);
  for (const t of TECH) if (hasTerm(h, t)) add(t);
  return [...out.values()];
}

const SHOWN = 3;
// Eşleşme sayısı payı paydada 5 ile sınırlı: 30 becerili profil, 4 eşleşmeyi seyreltmesin.
const SKILL_DENOM_CAP = 5;

function skillScore(p: ScoreProfile, j: ScoreJob): { n: number; reason?: string } {
  const terms = [...new Map(p.skills.map((s) => [flat(s).trim(), s])).entries()].filter(([k]) => k);
  if (!terms.length) return { n: 0 };
  const hay = flat(`${j.title} ${(j.description ?? "").slice(0, 4000)}`);
  const hit = terms.filter(([k]) => hay.includes(` ${k} `)).map(([, s]) => s);
  if (!hit.length) return { n: 0 };
  const n = 3 * Math.min(1, hit.length / Math.min(terms.length, SKILL_DENOM_CAP));
  return { n, reason: `${hit.length} beceri eşleşti: ${hit.slice(0, SHOWN).join(", ")}${hit.length > SHOWN ? "…" : ""}` };
}

const TR_WORDS = new Set(["ve", "ile", "icin", "bir", "bu", "olarak", "deneyim", "sahip", "tercihen", "arayis", "ekibimize", "gelistirme", "bilgisi", "veya", "yetenek", "sorumluluklar", "aranan", "nitelikler"]);
const EN_WORDS = new Set(["the", "and", "with", "for", "you", "our", "will", "experience", "team", "work", "we", "are", "of", "to", "in", "skills", "requirements", "responsibilities"]);
const DE_WORDS = new Set(["und", "der", "die", "das", "mit", "fur", "wir", "sie", "ein", "eine", "erfahrung"]);

/** Metnin dili (tr/en/de) ya da belirsizse null. */
export function textLang(text: string): "tr" | "en" | "de" | null {
  const words = norm(text.slice(0, 3000)).split(/[^a-z]+/);
  const count = (set: Set<string>) => words.filter((w) => set.has(w)).length;
  const c = { tr: count(TR_WORDS), en: count(EN_WORDS), de: count(DE_WORDS) };
  const [[lang, n], [, second]] = (Object.entries(c) as ["tr" | "en" | "de", number][]).sort((a, b) => b[1] - a[1]);
  return n >= 2 && n > second ? lang : null;
}

const LANG_ID: Record<string, "tr" | "en" | "de"> = { turkce: "tr", turkish: "tr", ingilizce: "en", english: "en", almanca: "de", german: "de", deutsch: "de" };

function extraScore(p: ScoreProfile, j: ScoreJob): { n: number; reasons: string[] } {
  let n = 0;
  const reasons: string[] = [];
  if (p.remoteOk && j.remote) {
    n += 0.5;
    reasons.push("Uzaktan ✓");
  }
  const lang = textLang(`${j.title} ${j.description ?? ""}`);
  // Profilde dil yoksa Türkçe/İngilizce varsayılır.
  const mine = p.languages.length ? p.languages.map((l) => LANG_ID[norm(l).trim()]).filter(Boolean) : ["tr", "en"];
  if (lang && mine.includes(lang)) {
    n += 0.5;
    reasons.push("Dil ✓");
  }
  return { n, reasons };
}

export function scoreJob(p: ScoreProfile, j: ScoreJob): Score {
  const f = fieldScore(p, j);
  const s = seniorityScore(p, j);
  const k = skillScore(p, j);
  const e = extraScore(p, j);
  const reasons = [f.reason, s.reason, k.reason, ...e.reasons].filter((x): x is string => !!x);
  const parts = { field: f.n, seniority: s.n, skills: round1(k.n), extra: e.n };
  return { score: Math.min(10, round1(f.n + s.n + k.n + e.n)), reasons, parts };
}

export type FirmScore = { score: number; reasons: string[]; bestJobId?: string };

/** Firma puanı: açık ilanlarının en yükseği, doğrulandıysa +0,5 (üst sınır 10). İlansız firma: yalnız ad + kanıt metninden alan/beceri; eşleşme yoksa null. */
export function scoreFirm(p: ScoreProfile, jobs: (ScoreJob & { id: string })[], o: { verified: boolean; name: string; evidence?: string | null; nameFields?: string[] }): FirmScore | null {
  if (jobs.length) {
    const best = jobs.map((j) => ({ j, s: scoreJob(p, j) })).reduce((a, b) => (b.s.score > a.s.score ? b : a));
    return { score: Math.min(10, round1(best.s.score + (o.verified ? 0.5 : 0))), reasons: o.verified ? [...best.s.reasons, "Doğrulandı ✓"] : best.s.reasons, bestJobId: best.j.id };
  }
  // shortcut: ilansız firmada ad/kanıt metni zayıf sinyal; seviye ve uzaktan/dil puanı sayılmaz (en çok 7).
  const s = scoreJob(p, { title: o.name, description: o.evidence, fields: detectFields(o.name), seniority: "unknown", remote: null });
  const n = s.parts.field + s.parts.skills;
  if (!n) return null;
  return { score: Math.min(10, round1(n + (o.verified ? 0.5 : 0))), reasons: s.reasons.filter((r) => !/belirsiz|^Dil/.test(r)) };
}

/** "8,5" (Türkçe ondalık); tam sayıda ondalık yok. */
export const fmtScore = (n: number) => n.toLocaleString("tr-TR", { maximumFractionDigits: 1 });
