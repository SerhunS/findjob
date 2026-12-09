import { classifyTitle, detectFields, isEngineeringJob, isTechJob } from "../lib/fields";
import { isEngineeringInternship, resolveSeniority, type LevelHints, type SenioritySource } from "../lib/seniority";
import type { Field } from "../lib/taxonomy";
import type { RawJob } from "./normalize";

// Teknik ilanlar kalır; ayrıca her seviyedeki mühendislik ilanları (Makine Mühendisi...) teknik olmasa da kalır (veri toplanır); yazılım/BT alanı olmayanlar yazılım profillerinde gösterilmez (lib/job-query, lib/score).
export function keepJob(j: Pick<RawJob, "title" | "description">): boolean {
  return isTechJob(j.title, j.description ?? "") || isEngineeringJob(j.title) || isEngineeringInternship(j.title);
}

/** Ham ilan + (kariyer.net detayından gelen) yapısal seviye alanları. */
export type LeveledJob = RawJob & LevelHints;
export type PreparedJob = RawJob & { seniority: string; senioritySource: SenioritySource | null; seniorityConfidence: number; levelRaw: string | null; experienceMin: number | null; experienceMax: number | null; fields: Field[] };

export function prepareJob(j: LeveledJob): PreparedJob {
  const r = resolveSeniority(j.title, j.description ?? "", j);
  return {
    ...j,
    seniority: r.seniority,
    senioritySource: r.source,
    seniorityConfidence: r.confidence,
    levelRaw: j.levelRaw ?? null,
    experienceMin: j.experienceMin ?? null,
    experienceMax: j.experienceMax ?? null,
    fields: detectFields(j.title, j.description ?? ""),
  };
}

/** Toplamada ilk süzgeç: kalacaklar + yapay zekânın karar vereceği belirsizler. */
export const keepOrMaybe = (j: Pick<RawJob, "title" | "description">): boolean => keepJob(j) || classifyTitle(j.title, j.description ?? "") === "ambiguous";

/** Temizlik betiği: saklı ilan kesin teknik olmayan mı? Belirsizler (yapay zekâ kararı gerekir) silinmez; elle eklenenler (manual*) hiç silinmez. */
export const isNonTechStored = (j: Pick<RawJob, "source" | "title" | "description">): boolean =>
  !j.source.startsWith("manual") && !keepOrMaybe(j);
