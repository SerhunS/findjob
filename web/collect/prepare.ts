import { classifyTitle, detectFields, isEngineeringJob, isTechJob } from "../lib/fields";
import { detectSeniority, isEngineeringInternship } from "../lib/seniority";
import type { Field } from "../lib/taxonomy";
import type { RawJob } from "./normalize";

// Teknik ilanlar kalır; ayrıca her seviyedeki mühendislik ilanları (Makine Mühendisi...) teknik olmasa da kalır (all_engineering kullanıcıları için).
export function keepJob(j: Pick<RawJob, "title" | "description">): boolean {
  return isTechJob(j.title, j.description ?? "") || isEngineeringJob(j.title) || isEngineeringInternship(j.title);
}

export type PreparedJob = RawJob & { seniority: string; fields: Field[] };

export function prepareJob(j: RawJob): PreparedJob {
  return { ...j, seniority: detectSeniority(j.title, j.description ?? ""), fields: detectFields(j.title, j.description ?? "") };
}

/** Toplamada ilk süzgeç: kalacaklar + yapay zekânın karar vereceği belirsizler. */
export const keepOrMaybe = (j: Pick<RawJob, "title" | "description">): boolean => keepJob(j) || classifyTitle(j.title, j.description ?? "") === "ambiguous";

/** Temizlik betiği: saklı ilan kesin teknik olmayan mı? Belirsizler (yapay zekâ kararı gerekir) silinmez; elle eklenenler (manual*) hiç silinmez. */
export const isNonTechStored = (j: Pick<RawJob, "source" | "title" | "description">): boolean =>
  !j.source.startsWith("manual") && !keepOrMaybe(j);
