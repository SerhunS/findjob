import { detectFields, isTechJob } from "../lib/fields";
import { detectSeniority, isEngineeringInternship } from "../lib/seniority";
import type { Field } from "../lib/taxonomy";
import type { RawJob } from "./normalize";

// Teknik ilanlar kalır; ayrıca "mühendis stajyeri" ilanları teknik olmasa da kalır (all_engineering kullanıcıları için).
export function keepJob(j: Pick<RawJob, "title" | "description">): boolean {
  return isTechJob(j.title, j.description ?? "") || isEngineeringInternship(j.title);
}

export type PreparedJob = RawJob & { seniority: string; fields: Field[] };

export function prepareJob(j: RawJob): PreparedJob {
  return { ...j, seniority: detectSeniority(j.title, j.description ?? ""), fields: detectFields(j.title, j.description ?? "") };
}
