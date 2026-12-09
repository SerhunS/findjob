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

// Meslek -> alanlar. Her alan tam bir mesleğe aittir. Şimdilik tek meslek var; yenisi eklenirken:
// FIELDS'e alanları, PROFESSIONS'a {id, label, fields, ...} girilir (ESCO/ISCO-08 eşlemesi: docs/PLAN.md V5; ESCO şimdilik içe alınmaz).
// shortcut: alan kimlikleri tek düz liste (FIELDS); meslek başına ayrı liste yok, çünkü tek meslek var.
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

export const PROFESSIONS = [
  {
    id: "computer_software",
    label: "Bilgisayar ve Yazılım Mühendisliği",
    fields: FIELD_IDS,
    /** Genel başvuru mailindeki ifade ("… alanlarında değerlendirilebilecek pozisyonlar"). */
    mail: { tr: "yazılım ve bilgisayar", en: "software and computer fields" },
  },
] as const;
export type ProfessionId = (typeof PROFESSIONS)[number]["id"];
export const PROFESSION_IDS = PROFESSIONS.map((p) => p.id) as readonly ProfessionId[];
export const DEFAULT_PROFESSION: ProfessionId = "computer_software";

/** Bilinmeyen/boş kimlik varsayılana düşer. */
export const professionOf = (id: string | null | undefined) => PROFESSIONS.find((p) => p.id === id) ?? PROFESSIONS[0];
/** Alanın ait olduğu meslek (alan tek mesleğe ait). */
export const professionOfField = (field: string) => PROFESSIONS.find((p) => (p.fields as readonly string[]).includes(field));

// Kimlik "all_engineering" kalır (veritabanında kayıtlı). Anlamı: seçili mesleğin TÜM alanları ("Tüm alanlar"); tüm mühendislik dalları DEĞİL.
export const ALL_ENGINEERING = "all_engineering";
export type FieldOrAll = Field | typeof ALL_ENGINEERING;
export const FIELD_OR_ALL_IDS: readonly FieldOrAll[] = [...FIELD_IDS, ALL_ENGINEERING];
/** "Tüm alanlar (Bilgisayar ve Yazılım Mühendisliği)" */
export const allFieldsLabel = (profession?: string | null) => `Tüm alanlar (${professionOf(profession).label})`;

/** Profilin somut alanları: "all_engineering" seçili mesleğin alanlarına açılır; diğerleri olduğu gibi (tek yer; her yerde bunu kullan). */
export function expandFields(p: { fields: readonly string[]; profession?: string | null }): Field[] {
  if (p.fields.includes(ALL_ENGINEERING)) return [...professionOf(p.profession).fields];
  return p.fields.filter((f): f is Field => (FIELD_IDS as readonly string[]).includes(f));
}

export const MAX_FIELDS = 5;

export function validateSearchProfile(p: { seniority: string[]; fields: string[]; profession?: string }): string[] {
  const errors: string[] = [];
  const { seniority, fields } = p;
  if (p.profession !== undefined && !(PROFESSION_IDS as readonly string[]).includes(p.profession)) errors.push("Geçersiz meslek.");
  if (seniority.length === 0) errors.push("En az bir deneyim seviyesi seçin.");
  else if (seniority.some((s) => !(SENIORITY_IDS as readonly string[]).includes(s))) errors.push("Geçersiz deneyim seviyesi.");
  if (fields.length < 1) errors.push("En az bir alan seçin.");
  else if (fields.length > MAX_FIELDS) errors.push(`En fazla ${MAX_FIELDS} alan seçebilirsiniz.`);
  const own = professionOf(p.profession).fields as readonly string[];
  if (fields.some((f) => f !== ALL_ENGINEERING && !own.includes(f))) errors.push("Geçersiz alan.");
  if (fields.includes(ALL_ENGINEERING)) {
    if (fields.length > 1) errors.push("“Tüm alanlar” seçiliyken başka alan seçilemez.");
  }
  return errors;
}
