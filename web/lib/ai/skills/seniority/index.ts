// seniority: kuralların çözemediği ilanların kıdem seviyesi (en çok BATCH ilan/istek). Ayrıntı: README.md, docs/AI-SKILLS.md.
// Günlük sınır ve 30 günlük önbellek lib/seniority-ai.ts (runSeniorityAI) içinde DB ile yürür; bu dosya yalnız tek istek tanımıdır.
import { SENIORITY_IDS, type Seniority } from "../../../taxonomy";
import { runSkill, type RunOpts, type Skill } from "../../skill";
import { SYSTEM } from "./prompt";

export const VERSION = 1;
export type AiJob = { id: string; title: string; description: string | null; companyName: string | null };
export type AiResult = { id: string; seniority: Seniority | "unknown"; confidence: number; reason: string };

export const BATCH = 10;
export const TITLE_ONLY_MAX = 0.7; // açıklamasız (yalnız başlık) ilanda güven tavanı
export const DESC_MAX = 2500;

const ALLOWED = new Set<string>([...SENIORITY_IDS, "unknown"]);
export const chunk = <T>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

const hasDesc = (j: AiJob) => !!j.description?.trim();

/** Modelin çıktısını doğrular: yalnız girdideki kimlikler, izin verilen seviyeler, 0..1 güven; gerisi atlanır. Yalnız başlıklı ilanda güven tavanlıdır. */
export function validateResults(raw: unknown, jobs: AiJob[]): AiResult[] {
  const list = (raw as { results?: unknown } | null)?.results;
  if (!Array.isArray(list)) return [];
  const byId = new Map(jobs.map((j) => [j.id, j]));
  const seen = new Set<string>();
  const out: AiResult[] = [];
  for (const r of list as Record<string, unknown>[]) {
    if (!r || typeof r.id !== "string" || seen.has(r.id)) continue;
    const j = byId.get(r.id);
    if (!j || typeof r.seniority !== "string" || !ALLOWED.has(r.seniority)) continue;
    const c = typeof r.confidence === "number" ? r.confidence : NaN;
    if (!Number.isFinite(c) || c < 0 || c > 1) continue;
    seen.add(r.id);
    out.push({
      id: r.id,
      seniority: r.seniority as AiResult["seniority"],
      confidence: hasDesc(j) ? c : Math.min(c, TITLE_ONLY_MAX),
      reason: typeof r.reason === "string" ? r.reason.slice(0, 200) : "",
    });
  }
  return out;
}


export const seniority: Skill<AiJob[], AiResult[]> = {
  name: "seniority",
  version: VERSION,
  purpose: "Kuralların çözemediği ilanlara kıdem seviyesi ve güven verir.",
  settings: { temperature: 0, json: true, timeoutMs: 15_000, maxInputChars: 40_000 },
  buildPrompt: (jobs) => ({
    system: SYSTEM,
    user: JSON.stringify(jobs.slice(0, BATCH).map((j) => ({ id: j.id, title: j.title, company: j.companyName ?? "", description: (j.description ?? "").slice(0, DESC_MAX) }))),
  }),
  // parse yalnız zarfı denetler; öğeler validate'te kimlik/seviye/güven açısından süzülür.
  parse: (raw) => (Array.isArray((raw as { results?: unknown } | null)?.results) ? (raw as { results: AiResult[] }).results : null),
  validate: (results, jobs) => validateResults({ results }, jobs.slice(0, BATCH)),
  fallback: () => null, // başarısızlık = null: çağıran sonra yeniden dener
};

/** En çok BATCH ilan için tek istek. Dönüş null = istek/ayrıştırma hatası (yeniden denenebilir); [] = geçerli ama sonuçsuz. */
export async function classifyJobs(jobs: AiJob[], opts: RunOpts = {}): Promise<AiResult[] | null> {
  if (!jobs.length) return [];
  return (await runSkill(seniority, jobs, opts)).output;
}
