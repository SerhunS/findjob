import { and, desc, eq, gte, inArray, isNull, ne, or, sql, type SQL } from "drizzle-orm";
import { BOARD_TYPES } from "../collect/boards";
import { db } from "../db";
import { application, company, job, profile, userJobScore, vote } from "../db/schema";
import { loadAnalyses } from "./job-analysis-db";
import { scoreJobs, type ScoreJob, type Score } from "./score";
import { getScoreProfile } from "./score-data";
import { labelCode, placeByCode } from "./places";
import { DEFAULT_PROFESSION, expandFields, FIELD_OR_ALL_IDS, JOB_SENIORITY_IDS, professionOf } from "./taxonomy";

// "gizlenen" anahtarı eski bağlantılar için kalır; arayüzde "İlgilenmediklerim".
export const JOB_TABS = ["yeni", "tumu", "basvurulan", "gizlenen"] as const;
export type JobTab = (typeof JOB_TABS)[number];
export const PAGE_SIZE = 20;
export const NEW_DAYS = 3;
export const DAY_OPTIONS = [1, 3, 7, 14, 30] as const;
export const SORTS = ["puan", "yeni"] as const;
export type JobSort = (typeof SORTS)[number];

export type JobFilters = {
  tab: JobTab;
  q: string;
  seniority: string[];
  unknown: boolean; // belirsiz=1: seviyesi belirsiz ilanlar da gelir (K11: varsayılan gizli)
  fields: string[];
  profession: string | null; // profilin mesleği (lib/taxonomy PROFESSIONS; profil yoksa null = meslek süzgeci yok); "all_engineering" bu mesleğin alanlarına açılır, meslek dışı ilanlar listelenmez
  remote: "" | "1" | "0"; // "" hepsi, "1" yalnızca uzaktan, "0" uzaktan hariç
  places: string[]; // süzgeç kodları: il "TR-35", şehir "DE-berlin", ülke "DE" (lib/places)
  allTurkey: boolean; // yerlere ek olarak "Türkiye geneli" ilanları
  remoteToo: boolean; // yerlere ek olarak uzaktan ilanlar
  hideNoTr: boolean; // uzaktan olup Türkiye'den başvurulamayanları (tr_eligible=no) gizle
  source: string;
  days: number | null;
  sort: JobSort; // puan = uygunluk puanı (yeni/tümü sekmelerinde ve profil varsa), yeni = tarih
  page: number;
};
export type ProfileDefaults = { seniority: string[]; profession?: string; fields: string[]; remoteOk: boolean; locations: string[] } | null;
type Params = Record<string, string | string[] | undefined>;

const list = (v: string | string[] | undefined) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
const one = (v: string | string[] | undefined) => list(v)[0] ?? "";
const inTurkey = (c: string) => c === "TR" || c.startsWith("TR-");
const only = (xs: string[], allowed: readonly string[]) => [...new Set(xs.filter((x) => allowed.includes(x)))];

/**
 * URL parametreleri -> süzgeç. `f=1` "form gönderildi" demektir: o zaman yalnızca URL geçerlidir.
 * Aksi halde (yeni/tümü sekmelerinde) profil varsayılanları kullanılır; başvurulan/gizlenen/paket
 * sekmelerinde profil süzgeci uygulanmaz ki kullanıcı kendi kayıtlarını görmeden kalmasın.
 */
export function parseJobParams(sp: Params, defaults: ProfileDefaults): JobFilters {
  const t = one(sp.sekme);
  const tab = (JOB_TABS as readonly string[]).includes(t) ? (t as JobTab) : "yeni";
  const submitted = one(sp.f) === "1";
  const useDefaults = !submitted && !!defaults && (tab === "yeni" || tab === "tumu");
  const days = Number(one(sp.gun));
  // Profil konumları (etiket) koda çevrilir; varsayılan süzgeç: o yerler + (Türkiye'deyse) Türkiye geneli + (uzaktan açıksa) uzaktan.
  const known = [...new Set((defaults?.locations ?? []).map(labelCode).filter((c): c is string => !!c))];
  const mine = useDefaults ? known : [];
  const trUser = !known.length || known.some(inTurkey); // yalnız konumu tamamen Türkiye dışı olan kullanıcıda varsayılan gizleme kapalı
  const page = Math.floor(Number(one(sp.sayfa)));
  return {
    tab,
    q: one(sp.q).trim().slice(0, 100),
    seniority: useDefaults ? defaults.seniority : only(list(sp.seviye), JOB_SENIORITY_IDS),
    unknown: one(sp.belirsiz) === "1",
    fields: useDefaults ? defaults.fields : only(list(sp.alan), FIELD_OR_ALL_IDS),
    profession: defaults ? (defaults.profession ?? DEFAULT_PROFESSION) : null,
    remote: one(sp.uzaktan) === "1" ? "1" : one(sp.uzaktan) === "0" ? "0" : useDefaults && !defaults.remoteOk ? "0" : "",
    places: useDefaults ? mine : [...new Set(list(sp.yer).filter((c) => placeByCode(c)))].slice(0, 10),
    allTurkey: useDefaults ? mine.some(inTurkey) : one(sp.tg) === "1",
    remoteToo: useDefaults ? mine.length > 0 && defaults.remoteOk : one(sp.uz) === "1",
    // Başvurulan/gizlenen sekmelerinde varsayılan kapalı: kullanıcı kendi kayıtlarını görmeden kalmasın.
    hideNoTr: submitted ? one(sp.tr) === "1" : (tab === "yeni" || tab === "tumu") && trUser,
    source: one(sp.kaynak).trim().slice(0, 60),
    days: (DAY_OPTIONS as readonly number[]).includes(days) ? days : null,
    sort: one(sp.sirala) === "yeni" ? "yeni" : "puan",
    page: page >= 1 ? Math.min(page, 1000) : 1,
  };
}

/** Süzgeci URL'ye çevirir (f=1 ile: görünen süzgeç aynen korunur). `patch` ile bir alan değiştirilebilir. */
export function jobHref(f: JobFilters, patch: Partial<JobFilters> = {}, base = "/ilanlar"): string {
  const g = { ...f, ...patch };
  const p = new URLSearchParams();
  if (g.tab !== "yeni") p.set("sekme", g.tab);
  p.set("f", "1");
  if (g.q) p.set("q", g.q);
  g.seniority.forEach((s) => p.append("seviye", s));
  if (g.unknown) p.set("belirsiz", "1");
  g.fields.forEach((s) => p.append("alan", s));
  if (g.remote) p.set("uzaktan", g.remote);
  g.places.forEach((c) => p.append("yer", c));
  if (g.allTurkey) p.set("tg", "1");
  if (g.remoteToo) p.set("uz", "1");
  if (g.hideNoTr) p.set("tr", "1");
  if (g.source) p.set("kaynak", g.source);
  if (g.days) p.set("gun", String(g.days));
  if (g.sort === "yeni") p.set("sirala", "yeni");
  if (g.page > 1) p.set("sayfa", String(g.page));
  return `${base}?${p}`;
}

/** LIKE özel karakterlerini kaçırır; kullanıcı "%" yazınca her şey eşleşmesin. */
export const likePattern = (s: string) => `%${s.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/**
 * Küme başına tek kart: ilan, kümesindeki en yeni AÇIK ilansa görünür (kümesiz ilan her zaman görünür).
 * shortcut: temsilci süzgeçlerden bağımsız seçilir (süzgece uymayan en yeni kopya kümeyi gizleyebilir); ilan başına ilişkili alt sorgu, indeks: job_cluster_idx.
 */
// Kopya kümesinde firmanın kendi ATS kaydı temsilcidir (işverenin metni, en güncel); yoksa en yeni kopya.
export const clusterRep = () =>
  sql`(${job.clusterId} is null or ${job.id} = (select j2.id from job j2 where j2.cluster_id = ${job.clusterId} and j2.closed_at is null order by (split_part(j2.source, ':', 1) in (${sql.join(BOARD_TYPES.map((t) => sql`${t}`), sql`, `)})) desc, coalesce(j2.posted_at, j2.first_seen_at) desc, j2.id desc limit 1))`;

/** Kümelerdeki açık ilan sayısı ("N kaynakta"). */
export async function clusterCounts(ids: (string | null)[]): Promise<Map<string, number>> {
  const list = [...new Set(ids.filter((x): x is string => !!x))];
  if (!list.length) return new Map();
  const rows = await db.select({ c: job.clusterId, n: sql<number>`count(*)::int` }).from(job).where(and(inArray(job.clusterId, list), isNull(job.closedAt))).groupBy(job.clusterId);
  return new Map(rows.map((r) => [r.c!, r.n]));
}

/**
 * Konum süzgeci, yalnız kodlarla. Seçilenler birleşimdir (VEYA): il/şehir kodu, ülke kodu, ayrıca seçildiyse "Türkiye geneli" ve "Uzaktan".
 * Uzaktan: ülkeye bağlı 'unknown' ilanlar hariç. Hiçbiri seçili değilse süzgeç yoktur (undefined). İzmir seçmek Türkiye geneli ya da uzaktan ilanları getirmez.
 */
export function placeCondition(places: string[], allTurkey = false, remoteToo = false): SQL | undefined {
  const overlap = (col: SQL, xs: string[]) => sql`${col} && array[${sql.join(xs.map((x) => sql`${x}`), sql`, `)}]::text[]`;
  const cities = places.filter((x) => x.includes("-"));
  const countries = places.filter((x) => !x.includes("-"));
  const w: SQL[] = [];
  if (cities.length) w.push(overlap(sql`${job.places}`, cities));
  if (countries.length) w.push(overlap(sql`${job.countryCodes}`, countries));
  if (allTurkey) w.push(eq(job.allTurkey, true));
  // S-2: uzaktan ilan, Türkiye'den uygunluğu "unknown" iken tek yabancı ülkeye bağlıysa (country_codes dolu) gelmez; "yes", "no" (ayrı hideNoTr süzer) ve ülkesiz olanlar gelir.
  if (remoteToo) w.push(and(eq(job.workMode, "remote"), sql`not (coalesce(${job.trEligible}, 'unknown') = 'unknown' and coalesce(cardinality(${job.countryCodes}), 0) > 0)`)!);
  return w.length ? or(...w) : undefined;
}

/**
 * İlan analizi (job_analysis) yazılım/BT rolü değil diyorsa (isSoftware=false: yapay zekâ ya da kural; yapay zekâ analizinde meslek etiketi yazılım dışı mühendislik adı taşıyorsa da false yazılır, lib/ai/skills/job-analysis) ilan meslek dışıdır.
 * Analizi olmayan ilanda yalnız alan kesişimi (lib/fields.ts başlık kuralları) karar verir.
 */
export const professionGuard = () => sql`not exists (select 1 from job_analysis ja where ja.job_id = ${job.id} and ja.data->>'isSoftware' = 'false')`;

const fieldsOverlap = (ids: readonly string[]) => sql`${job.fields} && array[${sql.join(ids.map((x) => sql`${x}`), sql`, `)}]::text[]`;

/** İlan, mesleğin içinde mi: alanı mesleğin alanlarından biriyle kesişir ve başka mesleğe sınıflanmamış (Firmalar sayıları, firma detayı). */
export const inProfession = (profession: string): SQL => and(fieldsOverlap(professionOf(profession).fields), professionGuard())!;

/** WHERE koşulları. `me`: oturumdaki kullanıcı; oy/başvuru birleşimleri (myVote, myApp) yalnızca ona aittir. */
export function jobConditions(f: JobFilters, now: Date, forStore = false): SQL[] {
  const c: (SQL | undefined)[] = [];
  const day = 86_400_000;
  const hidden = eq(vote.value, "not_for_me");
  if (f.tab !== "basvurulan") c.push(isNull(job.closedAt));
  if (f.tab === "yeni" || f.tab === "tumu") c.push(clusterRep());
  if (f.tab === "yeni") c.push(gte(job.firstSeenAt, new Date(now.getTime() - NEW_DAYS * day)), isNull(vote.id), isNull(application.id));
  // forStore: kayıtlı puan kümesi oya bağlı değildir (oy sonradan değişince puan eskimesin); oy süzgeci sorguda uygulanır.
  if (f.tab === "tumu" && !forStore) c.push(or(isNull(vote.id), sql`${vote.value} <> 'not_for_me'`));
  if (f.tab === "basvurulan") c.push(inArray(application.status, ["applied", "interview", "rejected", "offer"]));
  if (f.tab === "gizlenen") c.push(hidden);

  if (f.q) {
    const p = likePattern(f.q);
    c.push(or(sql`${job.title} ilike ${p}`, sql`${job.companyName} ilike ${p}`, sql`${job.location} ilike ${p}`, sql`exists (select 1 from company c where c.id = ${job.companyId} and c.display_name ilike ${p})`));
  }
  // K11: seviyesi belirsiz ilanlar yeni/tümü listesinde varsayılan gizli; belirsiz=1 (ya da seviye=unknown) ile gelir. Başvurulan/gizlenen sekmeleri kullanıcının kendi kaydıdır, süzülmez.
  const unknownOk = f.unknown || f.seniority.includes("unknown") || (f.tab !== "yeni" && f.tab !== "tumu");
  if (f.seniority.length) c.push(inArray(job.seniority, unknownOk ? [...f.seniority, "unknown"] : f.seniority));
  else if (!unknownOk) c.push(ne(job.seniority, "unknown"));
  // Meslek süzgeci: ilanın alanı seçili alanlarla ("Tüm alanlar" = mesleğin tüm alanları, expandFields) kesişmeli; alan seçilmediyse mesleğin alanlarıyla. Alanı boş mühendislik ilanları (gıda, makine, bakım...) gelmez.
  // Gezinme sekmelerinde (yeni/tümü) ayrıca başka mesleğe sınıflanmış ilanlar elenir (professionGuard); başvurulan/gizlenen kullanıcının kendi kaydıdır.
  const browse = f.tab === "yeni" || f.tab === "tumu";
  // Profili olmayan kullanıcı (profession null) tüm ilanları görür.
  const ids = f.fields.length ? expandFields(f) : browse && f.profession ? [...professionOf(f.profession).fields] : [];
  if (ids.length) c.push(fieldsOverlap(ids));
  if (browse && f.profession) c.push(professionGuard());
  if (f.remote === "1") c.push(eq(job.remote, true));
  if (f.remote === "0") c.push(sql`${job.remote} is not true`);
  const loc = placeCondition(f.places, f.allTurkey, f.remoteToo);
  if (loc) c.push(loc);
  if (f.hideNoTr) c.push(sql`(${job.workMode} is distinct from 'remote' or ${job.trEligible} is distinct from 'no')`);
  // Kaynak türü: "greenhouse:acme" -> "greenhouse".
  if (f.source) c.push(sql`split_part(${job.source}, ':', 1) = ${f.source}`);
  if (f.days) c.push(gte(sql`coalesce(${job.postedAt}, ${job.firstSeenAt})`, new Date(now.getTime() - f.days * day)));
  return c.filter((x): x is SQL => !!x);
}

export async function getProfileDefaults(userId: string): Promise<ProfileDefaults> {
  const [p] = await db.select({ seniority: profile.seniority, profession: profile.profession, fields: profile.fields, remoteOk: profile.remoteOk, locations: profile.locations }).from(profile).where(eq(profile.userId, userId));
  return p ?? null;
}

/** Başvurduklarım başvuru tarihine, İlgilenmediklerim oy tarihine göre; diğerleri ilan tarihine göre. */
export const jobOrder = (tab: JobTab) =>
  tab === "basvurulan"
    ? [desc(application.updatedAt)]
    : tab === "gizlenen"
      ? [desc(vote.updatedAt)]
      : [desc(sql`coalesce(${job.postedAt}, ${job.firstSeenAt})`), desc(job.firstSeenAt)];

// shortcut: sayfalama OFFSET ile; on binlerce ilanda keyset'e geçilmeli.
type ScoreRow = Pick<typeof job.$inferSelect, "id" | "title" | "description" | "fields" | "seniority" | "remote" | "postedAt" | "firstSeenAt" | "source" | "verifiedAt"> & { coVerified?: Date | null };
const toScoreJob = (j: ScoreRow): ScoreJob => ({ id: j.id, title: j.title, description: j.description, fields: j.fields, seniority: j.seniority, remote: j.remote, postedAt: j.postedAt, firstSeenAt: j.firstSeenAt, source: j.source, verified: !!(j.verifiedAt ?? j.coVerified) });

export type JobRow = { job: typeof job.$inferSelect; myVote: string | null; myApp: string | null; score: Score | null; sources: number };

/** Kayıtlı puan birleşimi (lib/score-store): satır yoksa jsr.job_id null (profil varsayılan kümesi dışındaki ilan). */
export const storedScoreJoin = (me: string) => and(eq(userJobScore.userId, me), eq(userJobScore.jobId, job.id));

/**
 * `scored`: kullanıcının puanları güncel (ensureFresh). Sayfa, kayıtlı puana göre SQL'de sıralanıp LIMIT/OFFSET ile kesilir; yalnız o sayfanın ilanları okunur.
 * shortcut: kullanıcının seçtiği süzgeç profil kümesinin dışına taşıyorsa kayıtsız ilanlar puan sırasının sonuna (tarih sırasıyla) düşer ve rozetleri yalnız sayfadaki ilanlar kümesinde (BM25) canlı hesaplanır.
 */
export async function searchJobs(f: JobFilters, me: string, now = new Date(), scored = false): Promise<{ rows: JobRow[]; total: number; pages: number }> {
  const t0 = Date.now();
  const where = and(...jobConditions(f, now));
  const [{ n: total }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(job)
    .leftJoin(vote, and(eq(vote.targetType, "job"), eq(vote.targetId, job.id), eq(vote.userId, me)))
    .leftJoin(application, and(eq(application.jobId, job.id), eq(application.userId, me)))
    .where(where);
  const t1 = Date.now();
  const byScore = scored && f.sort === "puan" && (f.tab === "yeni" || f.tab === "tumu");
  const order = byScore ? [sql`coalesce(${userJobScore.score}, -1) desc`, ...jobOrder(f.tab)] : jobOrder(f.tab);
  const raw = await db
    .select({ job, myVote: vote.value, myApp: application.status, coVerified: company.verifiedAt, stored: userJobScore.result, hasStored: sql<boolean>`${userJobScore.jobId} is not null` })
    .from(job)
    .leftJoin(company, eq(company.id, job.companyId))
    .leftJoin(vote, and(eq(vote.targetType, "job"), eq(vote.targetId, job.id), eq(vote.userId, me)))
    .leftJoin(application, and(eq(application.jobId, job.id), eq(application.userId, me)))
    .leftJoin(userJobScore, storedScoreJoin(me))
    .where(where)
    .orderBy(...order)
    .limit(PAGE_SIZE)
    .offset((f.page - 1) * PAGE_SIZE);
  const t2 = Date.now();
  const counts = await clusterCounts(raw.map((r) => r.job.clusterId));
  // Kayıtsız ilanlar (varsa) yalnız sayfa kümesinde canlı puanlanır.
  const missing = scored ? raw.filter((r) => !r.hasStored) : [];
  let live = new Map<string, Score | null>();
  if (missing.length) {
    const sp = await getScoreProfile(me);
    if (sp) {
      const analyses = await loadAnalyses(db, missing.map((r) => r.job.id));
      const rs = scoreJobs(sp, missing.map((r) => toScoreJob({ ...r.job, coVerified: r.coVerified })), now, analyses);
      live = new Map(missing.map((r, i) => [r.job.id, rs[i]]));
    }
  }
  const rows = raw.map((r) => ({ job: r.job, myVote: r.myVote, myApp: r.myApp, score: scored ? (r.hasStored ? ((r.stored as Score | null) ?? null) : (live.get(r.job.id) ?? null)) : null, sources: counts.get(r.job.clusterId ?? "") ?? 1 }));
  console.info(`[ilanlar] count ${t1 - t0} ms, page ${t2 - t1} ms, rest ${Date.now() - t2} ms (${rows.length}/${total}, puan ${byScore ? "kayıtlı" : "tarih"}, kayıtsız ${missing.length})`);
  return { rows, total, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

export async function jobSources(): Promise<string[]> {
  const t = sql<string>`split_part(${job.source}, ':', 1)`;
  const r = await db.selectDistinct({ t }).from(job).orderBy(t);
  return r.map((x) => x.t);
}
