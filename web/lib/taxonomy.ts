// Seviye ve alan sınıflandırması: profil, ilan ve CV rolleri aynı listeyi kullanır.
export const SENIORITY = [
  { id: "intern", label: "Stajyer" },
  { id: "new_grad", label: "Yeni mezun" },
  { id: "junior", label: "Junior (0–2 yıl)" },
  { id: "mid", label: "Mid (2–5 yıl)" },
  { id: "senior", label: "Senior (5+ yıl)" },
] as const;
export type Seniority = (typeof SENIORITY)[number]["id"];
export const SENIORITY_IDS = SENIORITY.map((s) => s.id) as readonly Seniority[];
// İlanlarda seviye tespit edilemeyebilir.
export type JobSeniority = Seniority | "unknown";
export const JOB_SENIORITY_IDS: readonly JobSeniority[] = [...SENIORITY_IDS, "unknown"];
export const UNKNOWN_SENIORITY_LABEL = "Belirsiz";

export const ALL_ENGINEERING = "all_engineering";
export const FIELDS = [
  { id: "backend", label: "Backend" },
  { id: "frontend", label: "Frontend" },
  { id: "fullstack", label: "Fullstack" },
  { id: "mobile", label: "Mobil" },
  { id: "devops", label: "DevOps / Cloud" },
  { id: "network", label: "Network / Sistem" },
  { id: "security", label: "Siber güvenlik" },
  { id: "data", label: "Veri / Yapay zekâ" },
  { id: "embedded", label: "Gömülü sistemler" },
  { id: "qa", label: "Test / QA" },
  { id: "game", label: "Oyun" },
  { id: "it_support", label: "IT destek" },
] as const;
export type Field = (typeof FIELDS)[number]["id"];
export const FIELD_IDS = FIELDS.map((f) => f.id) as readonly Field[];
export type FieldOrAll = Field | typeof ALL_ENGINEERING;
export const FIELD_OR_ALL_IDS: readonly FieldOrAll[] = [...FIELD_IDS, ALL_ENGINEERING];
export const ALL_ENGINEERING_LABEL = "Tüm mühendislik alanları";

export const MAX_FIELDS = 5;

// "Tüm mühendislik alanları" yalnızca staj arayanlara açık.
export function canUseAllEngineering(seniority: string[]): boolean {
  return seniority.includes("intern");
}

export function validateSearchProfile(p: { seniority: string[]; fields: string[] }): string[] {
  const errors: string[] = [];
  const { seniority, fields } = p;
  if (seniority.length === 0) errors.push("En az bir deneyim seviyesi seçin.");
  else if (seniority.some((s) => !(SENIORITY_IDS as readonly string[]).includes(s))) errors.push("Geçersiz deneyim seviyesi.");
  if (fields.length < 1) errors.push("En az bir alan seçin.");
  else if (fields.length > MAX_FIELDS) errors.push(`En fazla ${MAX_FIELDS} alan seçebilirsiniz.`);
  if (fields.some((f) => !(FIELD_OR_ALL_IDS as readonly string[]).includes(f))) errors.push("Geçersiz alan.");
  if (fields.includes(ALL_ENGINEERING)) {
    if (!canUseAllEngineering(seniority)) errors.push("“Tüm mühendislik alanları” yalnızca staj arayanlar için seçilebilir.");
    if (fields.length > 1) errors.push("“Tüm mühendislik alanları” seçiliyken başka alan seçilemez.");
  }
  return errors;
}
