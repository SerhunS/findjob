import { and, desc, eq, gte, inArray, isNull, ne, or, sql, type SQL } from "drizzle-orm";
import { db } from "../db";
import { application, company, job, profile, vote } from "../db/schema";
import { scoreJobs, type ScoreJob, type Score } from "./score";
import { getScoreProfile } from "./score-data";
import { labelCode, placeByCode } from "./places";
import { ALL_ENGINEERING, FIELD_IDS, FIELD_OR_ALL_IDS, JOB_SENIORITY_IDS } from "./taxonomy";

// "gizlenen" anahtarı eski bağlantılar için kalır; arayüzde "İlgilenmediklerim".
export const JOB_TABS = ["yeni", "tumu", "basvurulan", "gizlenen"] as const;
export type JobTab = (typeof JOB_TABS)[number];
export const PAGE_SIZE = 30;
export const NEW_DAYS = 3;
export const DAY_OPTIONS = [1, 3, 7, 14, 30] as const;
export const SORTS = ["puan", "yeni"] as const;
export type JobSort = (typeof SORTS)[number];
// shortcut: puan sıralaması en yeni SCORE_CAP ilan üzerinde JS'te yapılır; on binlerce ilanda SQL'e ya da önceden hesaplanmış puana geçilmeli.
export const SCORE_CAP = 1500;

export type JobFilters = {
  tab: JobTab;
  q: string;
  seniority: string[];
  unknown: boolean; // belirsiz=1: seviyesi belirsiz ilanlar da gelir (K11: varsayılan gizli)
  fields: string[];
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
export type ProfileDefaults = { seniority: string[]; fields: string[]; remoteOk: boolean; locations: string[] } | null;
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
export const clusterRep = () =>
  sql`(${job.clusterId} is null or ${job.id} = (select j2.id from job j2 where j2.cluster_id = ${job.clusterId} and j2.closed_at is null order by coalesce(j2.posted_at, j2.first_seen_at) desc, j2.id desc limit 1))`;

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

/** WHERE koşulları. `me`: oturumdaki kullanıcı; oy/başvuru birleşimleri (myVote, myApp) yalnızca ona aittir. */
export function jobConditions(f: JobFilters, now: Date): SQL[] {
  const c: (SQL | undefined)[] = [];
  const day = 86_400_000;
  const hidden = eq(vote.value, "not_for_me");
  if (f.tab !== "basvurulan") c.push(isNull(job.closedAt));
  if (f.tab === "yeni" || f.tab === "tumu") c.push(clusterRep());
  if (f.tab === "yeni") c.push(gte(job.firstSeenAt, new Date(now.getTime() - NEW_DAYS * day)), isNull(vote.id), isNull(application.id));
  if (f.tab === "tumu") c.push(or(isNull(vote.id), sql`${vote.value} <> 'not_for_me'`));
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
  // "Tüm yazılım ve bilgisayar alanları" (all_engineering) = 12 alanın hepsi: ilanın alanı bunlardan biriyle kesişmeli. Alanı boş mühendislik ilanları (gıda, makine, bakım...) gelmez.
  if (f.fields.length) {
    const ids = f.fields.includes(ALL_ENGINEERING) ? [...FIELD_IDS] : f.fields;
    c.push(sql`${job.fields} && array[${sql.join(ids.map((x) => sql`${x}`), sql`, `)}]::text[]`);
  }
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
  const [p] = await db.select({ seniority: profile.seniority, fields: profile.fields, remoteOk: profile.remoteOk, locations: profile.locations }).from(profile).where(eq(profile.userId, userId));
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

/** Puanlanacak aday ilanlar: süzgeçli, sekme sırasıyla en yeni SCORE_CAP. /ilanlar ve /firmalar aynı kümeyi (ve ortak BM25'i) kullanır. */
export function candidateRows(where: SQL | undefined, tab: JobTab, me: string) {
  return db
    .select({ id: job.id, companyId: job.companyId, title: job.title, fields: job.fields, seniority: job.seniority, remote: job.remote, description: sql<string | null>`left(${job.description}, 4000)`, postedAt: job.postedAt, firstSeenAt: job.firstSeenAt, source: job.source, verifiedAt: job.verifiedAt, coVerified: company.verifiedAt })
    .from(job)
    .leftJoin(company, eq(company.id, job.companyId))
    .leftJoin(vote, and(eq(vote.targetType, "job"), eq(vote.targetId, job.id), eq(vote.userId, me)))
    .leftJoin(application, and(eq(application.jobId, job.id), eq(application.userId, me)))
    .where(where)
    .orderBy(...jobOrder(tab))
    .limit(SCORE_CAP);
}

/** Firma sayfaları için: kullanıcının profil varsayılanlarıyla /ilanlar "Tümü" sekmesindeki aynı aday ilanlar ve ortak BM25 ile hesaplanan puanları. Profil yoksa boş. */
export async function scoredCandidates(me: string, now = new Date()) {
  const [sp, defaults] = await Promise.all([getScoreProfile(me), getProfileDefaults(me)]);
  if (!sp) return null;
  const f = parseJobParams({ sekme: "tumu" }, defaults);
  const cand = await candidateRows(and(...jobConditions(f, now)), f.tab, me);
  const rs = scoreJobs(sp, cand.map(toScoreJob));
  return { sp, cand, rs };
}

export type JobRow = { job: typeof job.$inferSelect; myVote: string | null; myApp: string | null; score: Score | null; sources: number };

export async function searchJobs(f: JobFilters, me: string, now = new Date()): Promise<{ rows: JobRow[]; total: number; pages: number }> {
  const where = and(...jobConditions(f, now));
  const base = () =>
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(job)
      .leftJoin(vote, and(eq(vote.targetType, "job"), eq(vote.targetId, job.id), eq(vote.userId, me)))
      .leftJoin(application, and(eq(application.jobId, job.id), eq(application.userId, me)))
      .where(where);
  const [{ n: total }, sp] = await Promise.all([base().then((r) => r[0]), getScoreProfile(me)]);
  const byScore = !!sp && f.sort === "puan" && (f.tab === "yeni" || f.tab === "tumu");
  const full = () =>
    db
      .select({ job, myVote: vote.value, myApp: application.status, coVerified: company.verifiedAt })
      .from(job)
      .leftJoin(company, eq(company.id, job.companyId))
      .leftJoin(vote, and(eq(vote.targetType, "job"), eq(vote.targetId, job.id), eq(vote.userId, me)))
      .leftJoin(application, and(eq(application.jobId, job.id), eq(application.userId, me)));
  let raw;
  let shown = total;
  let scored: Map<string, Score | null> | null = null;
  if (byScore && sp) {
    // Aday ilanlar (en yeni SCORE_CAP): yalnız puan için gereken sütunlar, açıklama 4k'ya kısaltılmış; puanla, sırala, sayfayı kes.
    const cand = await candidateRows(where, f.tab, me);
    shown = cand.length;
    const rs = scoreJobs(sp, cand.map(toScoreJob));
    scored = new Map(cand.map((c, i) => [c.id, rs[i]]));
    const ids = cand
      .map((c, i) => ({ id: c.id, s: rs[i]?.score ?? -1 })) // elenen ilan (null) sona
      .sort((a, b) => b.s - a.s) // kararlı sıralama: eşit puanda en yeni önce kalır
      .slice((f.page - 1) * PAGE_SIZE, f.page * PAGE_SIZE)
      .map((x) => x.id);
    const got = ids.length ? await full().where(inArray(job.id, ids)) : [];
    const at = new Map(got.map((r) => [r.job.id, r]));
    raw = ids.map((id) => at.get(id)!).filter(Boolean);
  } else {
    raw = await full().where(where).orderBy(...jobOrder(f.tab)).limit(PAGE_SIZE).offset((f.page - 1) * PAGE_SIZE);
  }
  const counts = await clusterCounts(raw.map((r) => r.job.clusterId));
  // shortcut: puan dışı sıralamada metin (BM25) normalleştirmesi yalnız sayfadaki ilanlar kümesine göre yapılır; rozet sıralamaya göre küçük farklar gösterebilir.
  const pageScores = sp && !scored ? scoreJobs(sp, raw.map((r) => toScoreJob({ ...r.job, coVerified: r.coVerified }))) : null;
  const rows = raw.map((r, i) => ({ job: r.job, myVote: r.myVote, myApp: r.myApp, score: sp ? (scored ? (scored.get(r.job.id) ?? null) : pageScores![i]) : null, sources: counts.get(r.job.clusterId ?? "") ?? 1 }));
  return { rows, total, pages: Math.max(1, Math.ceil(shown / PAGE_SIZE)) };
}

export async function jobSources(): Promise<string[]> {
  const t = sql<string>`split_part(${job.source}, ':', 1)`;
  const r = await db.selectDistinct({ t }).from(job).orderBy(t);
  return r.map((x) => x.t);
}
