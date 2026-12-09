import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { APPLY_METHODS } from "../lib/verify-parse";
import { SENIORITY_SOURCES } from "../lib/seniority";
import { FIELD_OR_ALL_IDS, JOB_SENIORITY_IDS, SENIORITY_IDS } from "../lib/taxonomy";

// --- Better Auth tabloları -------------------------------------------------
export const user = pgTable(
  "user",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    role: text("role").notNull().default("member"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("user_role_check", sql`${t.role} in ('admin', 'member')`)],
);

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [index("session_user_id_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("account_user_id_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

// Better Auth hız sınırı (veritabanı deposu; sunucusuz ortamda bellek deposu işe yaramaz)
export const rateLimit = pgTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

// --- Davetler --------------------------------------------------------------
export const invites = pgTable(
  "invites",
  {
    id: text("id").primaryKey(),
    code: text("code").notNull(),
    note: text("note"),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    usedBy: text("used_by").references(() => user.id, { onDelete: "set null" }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("invites_code_uq").on(t.code), index("invites_created_by_idx").on(t.createdBy)],
);

// --- Şema v1: profil, gerçekler, CV, firma, ilan, oy, başvuru, tarama ------
const q = (xs: readonly string[]) => xs.map((x) => `'${x}'`).join(", ");
const inList = (col: AnyPgColumn, xs: readonly string[]) => sql`${col} in (${sql.raw(q(xs))})`;
const tz = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => tz("created_at").notNull().defaultNow();
const updatedAt = () => tz("updated_at").notNull().defaultNow();
const userFk = () =>
  text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });

// Arama profili: deneyim seviyesi + alan. "all_engineering" her seviyede, tek başına seçilir (lib/taxonomy).
export const profile = pgTable(
  "profile",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => user.id, { onDelete: "cascade" }),
    seniority: text("seniority").array().notNull(),
    // Meslek (lib/taxonomy PROFESSIONS); "all_engineering" alanı bu mesleğin tüm alanlarına açılır.
    profession: text("profession").notNull().default("computer_software"),
    fields: text("fields").array().notNull(),
    locations: text("locations").array().notNull().default(sql`'{}'`),
    remoteOk: boolean("remote_ok").notNull().default(true),
    languages: text("languages").array().notNull().default(sql`'{}'`),
    onboardingStep: integer("onboarding_step").notNull().default(0),
    kvkkAcceptedAt: tz("kvkk_accepted_at"),
    aiConsent: boolean("ai_consent").notNull().default(false),
    // Genel CV'nin bölüm sırası (lib/cv-order anahtarları); null = şablon sırası. Kayıt sırası fact.sort'ta.
    cvSectionOrder: text("cv_section_order").array(),
    // Günlük yapay zekâ ayıklama sayacı (İstanbul günü); bkz. lib/ai-quota.
    aiDay: date("ai_day", { mode: "string" }),
    aiCount: integer("ai_count"),
    theme: text("theme"), // "light" | "dark"; boşsa kullanıcı henüz seçmemiş (varsayılan koyu)
    updatedAt: updatedAt(),
  },
  (t) => [
    check("profile_seniority_len_check", sql`cardinality(${t.seniority}) >= 1`),
    check("profile_fields_len_check", sql`cardinality(${t.fields}) between 1 and 5`),
    check("profile_seniority_allowed_check", sql`${t.seniority} <@ array[${sql.raw(q(SENIORITY_IDS))}]::text[]`),
    check("profile_fields_allowed_check", sql`${t.fields} <@ array[${sql.raw(q(FIELD_OR_ALL_IDS))}]::text[]`),
    check(
      "profile_all_engineering_check",
      sql`not ('all_engineering' = any(${t.fields})) or cardinality(${t.fields}) = 1`,
    ),
  ],
);

// "Gerçekler": CV'lerin tek kaynağı; kullanıcının doğruladığı yapılandırılmış kayıtlar.
export const FACT_KINDS = ["contact", "summary", "experience", "education", "project", "skill", "certificate", "language", "link"] as const;
export const fact = pgTable(
  "fact",
  {
    id: text("id").primaryKey(),
    userId: userFk(),
    kind: text("kind").notNull(),
    data: jsonb("data").notNull(),
    sort: integer("sort").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("fact_user_id_idx").on(t.userId), check("fact_kind_check", inList(t.kind, FACT_KINDS))],
);

// Rol (alan) başına bir CV. Elle düzenlenmişse gerçekler değişince factsChangedAt işaretlenir
// ve arayüz "güncelleyeyim mi?" diye sorar; sessizce üzerine yazılmaz.
export const cv = pgTable(
  "cv",
  {
    id: text("id").primaryKey(),
    userId: userFk(),
    field: text("field").notNull(),
    title: text("title").notNull(),
    content: jsonb("content").notNull(),
    manuallyEdited: boolean("manually_edited").notNull().default(false),
    factsChangedAt: tz("facts_changed_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("cv_user_field_uq").on(t.userId, t.field), check("cv_field_check", inList(t.field, FIELD_OR_ALL_IDS))],
);

export const company = pgTable("company", {
  id: text("id").primaryKey(),
  name: text("name").notNull(), // resmî (hukuki) ad
  displayName: text("display_name"), // okunur ad (lib/company-name); boşsa name gösterilir
  normalizedName: text("normalized_name").notNull().unique(),
  domain: text("domain"),
  website: text("website"),
  country: text("country"),
  city: text("city"),
  source: text("source"),
  verifiedAt: tz("verified_at"), // son tek tıkla doğrulama (24 saat önbellek)
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const COMPANY_EVIDENCE_KINDS = ["website", "email", "phone", "address", "linkedin", "careers"] as const;
export const companyEvidence = pgTable(
  "company_evidence",
  {
    id: text("id").primaryKey(),
    companyId: text("company_id")
      .notNull()
      .references(() => company.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    value: text("value").notNull(),
    sourceUrl: text("source_url"),
    verifiedAt: tz("verified_at"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("company_evidence_uq").on(t.companyId, t.kind, t.value),
    check("company_evidence_kind_check", inList(t.kind, COMPANY_EVIDENCE_KINDS)),
  ],
);

export const job = pgTable(
  "job",
  {
    id: text("id").primaryKey(),
    source: text("source").notNull(),
    externalId: text("external_id").notNull(),
    url: text("url").notNull(),
    title: text("title").notNull(),
    companyId: text("company_id").references(() => company.id, { onDelete: "set null" }),
    companyName: text("company_name"), // kaynaktaki ham ad
    clusterId: text("cluster_id"), // aynı firma + sadeleşmiş başlık + ülke (lib/job-cluster); null = tek başına
    location: text("location"),
    country: text("country"),
    remote: boolean("remote"),
    // Yapılandırılmış konum (lib/geo): places = il/şehir kodları ("TR-35", "DE-berlin") ve şehri bilinmeyen yalın ülke kodu ("DE"); countryCodes = tüm ülke kodları.
    places: text("places").array().notNull().default(sql`'{}'`),
    countryCodes: text("country_codes").array().notNull().default(sql`'{}'`),
    workMode: text("work_mode"), // remote | hybrid | onsite | null (bilinmiyor)
    allTurkey: boolean("all_turkey").notNull().default(false), // "Türkiye geneli"
    trEligible: text("tr_eligible"), // yalnız uzaktan ilanlar: yes | no | unknown (Türkiye'den başvurulabilir mi)
    seniority: text("seniority").notNull().default("unknown"),
    fields: text("fields").array().notNull().default(sql`'{}'`),
    description: text("description"),
    postedAt: tz("posted_at"),
    firstSeenAt: tz("first_seen_at").notNull().defaultNow(),
    lastSeenAt: tz("last_seen_at").notNull().defaultNow(),
    closedAt: tz("closed_at"),
    verifiedAt: tz("verified_at"),
    applyMethod: text("apply_method"), // email | ats | kariyer.net | linkedin | site
    applyEmail: text("apply_email"),
    // V2: seviye kaynağı/güveni; kariyer.net yapısal alanları (ham "Pozisyon Seviyesi" + deneyim yılı); detay çekildi mi; son canlılık denetimi.
    senioritySource: text("seniority_source"), // field | years | title | desc | model | ai | user; null = eski/belirsiz
    seniorityConfidence: real("seniority_confidence"),
    levelRaw: text("level_raw"),
    experienceMin: integer("experience_min"),
    experienceMax: integer("experience_max"),
    detailFetchedAt: tz("detail_fetched_at"),
    liveCheckedAt: tz("live_checked_at"),
    seniorityAiAt: tz("seniority_ai_at"), // S5: yapay zekâya son sorulma zamanı (önbellek 30 gün + günlük sınır sayacı)
  },
  (t) => [
    uniqueIndex("job_source_external_uq").on(t.source, t.externalId),
    index("job_seniority_idx").on(t.seniority),
    index("job_last_seen_idx").on(t.lastSeenAt),
    index("job_cluster_idx").on(t.clusterId),
    index("job_fields_gin_idx").using("gin", t.fields),
    index("job_places_gin_idx").using("gin", t.places),
    index("job_country_codes_gin_idx").using("gin", t.countryCodes),
    check("job_work_mode_check", sql`${t.workMode} is null or ${t.workMode} in ('remote', 'hybrid', 'onsite')`),
    check("job_tr_eligible_check", sql`${t.trEligible} is null or ${t.trEligible} in ('yes', 'no', 'unknown')`),
    check("job_seniority_check", inList(t.seniority, JOB_SENIORITY_IDS)),
    check("job_seniority_source_check", sql`${t.senioritySource} is null or ${t.senioritySource} in (${sql.raw(q(SENIORITY_SOURCES))})`),
    check("job_apply_method_check", sql`${t.applyMethod} is null or ${t.applyMethod} in (${sql.raw(q(APPLY_METHODS))})`),
  ],
);

// Oylar: hesap silinse de oy anonim olarak kalır (userId set null).
export const vote = pgTable(
  "vote",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    targetType: text("target_type").notNull(),
    targetId: text("target_id").notNull(),
    value: text("value").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("vote_user_target_uq").on(t.userId, t.targetType, t.targetId).where(sql`${t.userId} is not null`),
    index("vote_target_idx").on(t.targetType, t.targetId),
    check("vote_target_type_check", inList(t.targetType, ["job", "company"])),
    check("vote_value_check", inList(t.value, ["ok", "wrong", "not_for_me"])),
  ],
);

export const APPLICATION_STATUSES = ["prepared", "applied", "interview", "rejected", "offer"] as const;
export const application = pgTable(
  "application",
  {
    id: text("id").primaryKey(),
    userId: userFk(),
    jobId: text("job_id")
      .notNull()
      .references(() => job.id, { onDelete: "cascade" }),
    cvId: text("cv_id").references(() => cv.id, { onDelete: "set null" }),
    status: text("status").notNull().default("prepared"),
    note: text("note"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("application_user_job_uq").on(t.userId, t.jobId),
    check("application_status_check", inList(t.status, APPLICATION_STATUSES)),
  ],
);

// "Benim için tara": kullanıcı başına İstanbul gününde en fazla 1 istek (day = İstanbul tarihi).
// Hata olursa hak iadesi: uygulama bu satırı siler (status='failed' satırı hakkı tüketmeye devam eder).
export const SCAN_STATUSES = ["queued", "running", "done", "failed"] as const;
export const scanRequest = pgTable(
  "scan_request",
  {
    id: text("id").primaryKey(),
    userId: userFk(),
    day: date("day").notNull(),
    status: text("status").notNull().default("queued"),
    error: text("error"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("scan_request_user_day_uq").on(t.userId, t.day),
    check("scan_request_status_check", inList(t.status, SCAN_STATUSES)),
  ],
);

// İlan taraması koşuları (cron / admin / CLI); son koşunun özeti admin "Tarama" sayfasında gösterilir.
export const COLLECT_TRIGGERS = ["cron", "admin", "cli"] as const;
export const collectRun = pgTable(
  "collect_run",
  {
    id: text("id").primaryKey(),
    startedAt: tz("started_at").notNull(),
    finishedAt: tz("finished_at").notNull(),
    trigger: text("trigger").notNull(),
    summary: jsonb("summary").notNull(),
  },
  (t) => [check("collect_run_trigger_check", inList(t.trigger, COLLECT_TRIGGERS))],
);

// Tarama durumu (anahtar-değer): LinkedIn kota sayaçları, sorgu imleci, bekleyen Apify koşusu.
export const collectState = pgTable("collect_state", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: updatedAt(),
});

// Kullanıcının belgeleri: ilana özel üretilen CV (PDF/Word), mail metni ve yüklediği CV dosyası.
// İlan/firma silinirse belge kalır (set null); kullanıcı silinirse belgeleri de gider.
const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });
export const DOCUMENT_KINDS = ["cv_pdf", "cv_docx", "mail", "uploaded_cv"] as const;
export const document = pgTable(
  "document",
  {
    id: text("id").primaryKey(),
    userId: userFk(),
    jobId: text("job_id").references(() => job.id, { onDelete: "set null" }),
    companyId: text("company_id").references(() => company.id, { onDelete: "set null" }),
    kind: text("kind").notNull(),
    field: text("field"),
    filename: text("filename").notNull(),
    mime: text("mime").notNull(),
    bytes: bytea("bytes"), // mail için null
    body: text("body"), // yalnızca mail
    createdAt: createdAt(),
  },
  (t) => [
    index("document_user_idx").on(t.userId),
    index("document_job_idx").on(t.jobId),
    check("document_kind_check", inList(t.kind, DOCUMENT_KINDS)),
  ],
);

// İlana özel CV (G3): genel CV'nin kopyasından, ilan başına en son hazırlanan içerik (CvDoc). Genel CV'ye hiç dokunmaz.
// savedAt boşsa taslak: "Belgelerime kaydet" dolduruncaya kadar başvuru belgeleri genel CV'den üretilir.
export const jobCv = pgTable(
  "job_cv",
  {
    userId: userFk(),
    jobId: text("job_id")
      .notNull()
      .references(() => job.id, { onDelete: "cascade" }),
    content: jsonb("content").notNull(),
    savedAt: tz("saved_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.jobId] })],
);

// İlan analizi (lib/job-analysis, lib/ai/skills/job-analysis): ilan başına tek satır, önbellek de budur.
// content_hash = md5(başlık + açıklamanın ilk 8000 karakteri): değişirse yeniden analiz. created_at = son yazılma (yeniden analizde yenilenir); ai_at = yapay zekâya son sorulma (günlük sınır sayacı).
export const jobAnalysis = pgTable(
  "job_analysis",
  {
    jobId: text("job_id")
      .primaryKey()
      .references(() => job.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    source: text("source").notNull(), // 'ai' | 'rules'
    contentHash: text("content_hash").notNull(),
    data: jsonb("data").notNull(), // StoredAnalysis: gereksinimler, sorumluluklar, meslek... + rules (puanlama girdileri)
    aiAt: tz("ai_at"),
    createdAt: createdAt(),
  },
  (t) => [check("job_analysis_source_check", sql`${t.source} in ('ai', 'rules')`), index("job_analysis_source_idx").on(t.source)],
);

// "İlgileniyorum": kullanıcıya özel yıldız. Oylardan ayrı: oylar ortak havuz anlamı taşır.
export const interest = pgTable(
  "interest",
  {
    userId: userFk(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id").notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.targetType, t.targetId] }), check("interest_target_type_check", inList(t.targetType, ["job", "company"]))],
);

// Önceden hesaplanmış uygunluk puanı (kullanıcı × ilan), lib/score-store. result = MatchResult; kesin elenen ilanda null (puan de null).
export const userJobScore = pgTable(
  "user_job_score",
  {
    userId: userFk(),
    jobId: text("job_id")
      .notNull()
      .references(() => job.id, { onDelete: "cascade" }),
    score: real("score"),
    result: jsonb("result"),
    computedAt: tz("computed_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.jobId] }), index("user_job_score_user_score_idx").on(t.userId, t.score.desc().nullsLast())],
);

// Kullanıcı başına puan durumu: girdi özeti (profil + gerçekler + ağırlıklar + puan sürümü) ve ilan kümesi damgası değişince satırlar eskir.
export const userScoreState = pgTable("user_score_state", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  inputHash: text("input_hash").notNull(),
  jobStamp: text("job_stamp").notNull(),
  computedAt: tz("computed_at").notNull().defaultNow(),
  jobCount: integer("job_count").notNull().default(0),
});

export type User = typeof user.$inferSelect;
export type Invite = typeof invites.$inferSelect;
export type Profile = typeof profile.$inferSelect;
export type Fact = typeof fact.$inferSelect;
export type Cv = typeof cv.$inferSelect;
export type Company = typeof company.$inferSelect;
export type CompanyEvidence = typeof companyEvidence.$inferSelect;
export type Job = typeof job.$inferSelect;
export type Vote = typeof vote.$inferSelect;
export type Application = typeof application.$inferSelect;
export type ScanRequest = typeof scanRequest.$inferSelect;
export type Document = typeof document.$inferSelect;

// Puan ağırlıkları (lib/score-weights). scope: 'global' (varsayılan satır, migration ekler) ya da kullanıcı kimliği (isteğe bağlı kişisel).
// Gece çalışacak öğrenme işi buraya yazar; uygulama yalnızca okur.
export const scoreWeights = pgTable("score_weights", {
  scope: text("scope").primaryKey(),
  userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
  weights: jsonb("weights").notNull(),
  updatedAt: updatedAt(),
});

// Öğrenci doğrulaması (.edu.tr e-posta kodu). Kullanıcı başına tek satır; kod yalnızca sha256(kod + userId) olarak durur.
// Doğrulanmış e-posta tek hesaba aittir (kısmi tekil indeks). send_count/window_started_at: saatte 3 gönderim sınırı.
export const studentVerification = pgTable(
  "student_verification",
  {
    userId: text("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    codeHash: text("code_hash"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    attempts: integer("attempts").notNull().default(0),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    sendCount: integer("send_count").notNull().default(0),
    windowStartedAt: timestamp("window_started_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("student_verification_verified_email_uq").on(t.email).where(sql`${t.verifiedAt} is not null`)],
);

// Doğruluk örneklemi (admin "Sağlık"): genel etiket tablosu. kind = "seniority:<seniority_source>" | "location";
// predicted = sistemin değeri, actual = adminin doğru dediği değer. Tablo adı görev tanımına göre seniority_label.
export const seniorityLabel = pgTable(
  "seniority_label",
  {
    id: text("id").primaryKey(),
    kind: text("kind").notNull(),
    jobId: text("job_id").notNull().references(() => job.id, { onDelete: "cascade" }),
    predicted: text("predicted").notNull(),
    actual: text("actual").notNull(),
    labeledBy: text("labeled_by").references(() => user.id, { onDelete: "set null" }),
    labeledAt: tz("labeled_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("seniority_label_kind_job_uq").on(t.kind, t.jobId)],
);
