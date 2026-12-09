// /firmalar veri katmanı: kayıtlı puanlarla SQL sayfalama (lib/score-store).
import { and, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { db } from "../db";
import { company, companyEvidence, job, userJobScore, vote } from "../db/schema";
import { companyLabel } from "./company-name";
import { getProfileDefaults, inProfession, likePattern, PAGE_SIZE, placeCondition } from "./job-query";
import { firmFromScored, scoreFirmWithoutJobs, type FirmScore, type MatchResult } from "./score";
import { getScoreProfile } from "./score-data";
import { ensureFresh } from "./score-store";
import { DEFAULT_PROFESSION } from "./taxonomy";
import { voteStatus } from "./verify-parse";

export type FirmRow = { id: string; name: string; displayName: string | null; n: number; label: string; fs: FirmScore | null; shownJobs: { id: string; title: string }[]; status: ReturnType<typeof voteStatus> };

export async function searchFirms(o: { active: "ilanli" | "tumu"; q: string; places: string[]; page: number }, me: string): Promise<{ rows: FirmRow[]; total: number; pages: number; scored: boolean }> {
  const { active, q, places, page } = o;
  const inPlace = placeCondition(places);
  const where = and(
    q ? or(ilike(company.name, likePattern(q)), ilike(company.displayName, likePattern(q)), ilike(company.domain, likePattern(q))) : undefined,
    inPlace && sql`exists (select 1 from ${job} where ${job.companyId} = ${company.id} and ${job.closedAt} is null and ${inPlace})`,
  );
  // Puan: kayıtlı puanlar (lib/score-store; /ilanlar "Tümü" sekmesiyle aynı profil kümesi). Firma puanı = en iyi ilanın puanı (+0,5 doğrulandıysa, en çok 10), SQL'de hesaplanıp sıralanır ve sayfalanır.
  const t0 = Date.now();
  const [scored, defaults] = await Promise.all([ensureFresh(me), getProfileDefaults(me)]);
  const t1 = Date.now();
  // Açık ilan sayısı yalnız profilin mesleği içindeki ilanları sayar (meslek dışı ilanlar firmada da görünmez).
  const openJobs = db.select({ companyId: job.companyId, n: sql<number>`count(*)::int`.as("n") }).from(job).where(and(isNull(job.closedAt), defaults ? inProfession(defaults.profession ?? DEFAULT_PROFESSION) : undefined)).groupBy(job.companyId).as("oj");
  const stored = db
    .select({ companyId: job.companyId, best: sql<number | null>`max(${userJobScore.score})`.as("best"), cnt: sql<number>`count(*)::int`.as("cnt") })
    .from(userJobScore)
    .innerJoin(job, eq(job.id, userJobScore.jobId))
    .where(eq(userJobScore.userId, me))
    .groupBy(job.companyId)
    .as("cs");
  const n = sql<number>`coalesce(${openJobs.n}, 0)`;
  const verifiedSql = sql`(exists (select 1 from vote v where v.target_type = 'company' and v.target_id = ${company.id} and v.value = 'ok') and not exists (select 1 from vote v where v.target_type = 'company' and v.target_id = ${company.id} and v.value = 'wrong'))`;
  const scoreSql = sql<number | null>`case when ${stored.best} is null then null else least(10, round(${stored.best}::numeric / 10, 1) + case when ${verifiedSql} then 0.5 else 0 end) end`;
  // Profil varsa "ilanı olanlar" = puan kümesinde ilanı olanlar; yoksa açık ilanı olanlar.
  const listed = active === "ilanli" ? (scored ? sql`${stored.cnt} > 0` : sql`${n} > 0`) : undefined;
  const filter = and(where, listed);
  const base = () => db.select({ id: company.id }).from(company).leftJoin(openJobs, eq(openJobs.companyId, company.id)).leftJoin(stored, eq(stored.companyId, company.id)).where(filter);
  const [[{ total }], page20] = await Promise.all([
    db.select({ total: sql<number>`count(*)::int` }).from(base().as("f")),
    db
      .select({ id: company.id, name: company.name, displayName: company.displayName, n: n.as("n"), score: scoreSql.as("score") })
      .from(company)
      .leftJoin(openJobs, eq(openJobs.companyId, company.id))
      .leftJoin(stored, eq(stored.companyId, company.id))
      .where(filter)
      .orderBy(sql`score desc nulls last`, desc(n), sql`lower(coalesce(${company.displayName}, ${company.name}))`, company.id)
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
  ]);
  const t2 = Date.now();
  const ids = page20.map((c) => c.id);
  // Yalnız gösterilen firmalar için: oylar, en iyi ilanlar (kayıtlı puanla), "Tümü" sekmesinde kanıt metni.
  const [voteRows, jobRows, evRows] = await Promise.all([
    ids.length ? db.select({ id: vote.targetId, value: vote.value, n: sql<number>`count(*)::int` }).from(vote).where(and(eq(vote.targetType, "company"), inArray(vote.value, ["ok", "wrong"]), inArray(vote.targetId, ids))).groupBy(vote.targetId, vote.value) : [],
    scored && ids.length
      ? db
          .select({ companyId: job.companyId, id: job.id, title: job.title, result: userJobScore.result })
          .from(userJobScore)
          .innerJoin(job, eq(job.id, userJobScore.jobId))
          .where(and(eq(userJobScore.userId, me), inArray(job.companyId, ids)))
          .orderBy(sql`coalesce(${userJobScore.score}, -1) desc`, desc(sql`coalesce(${job.postedAt}, ${job.firstSeenAt})`), job.id)
      : [],
    scored && active === "tumu" && ids.length ? db.select({ id: companyEvidence.companyId, ev: sql<string>`string_agg(${companyEvidence.value}, ' ')` }).from(companyEvidence).where(inArray(companyEvidence.companyId, ids)).groupBy(companyEvidence.companyId) : [],
  ]);
  const counts = new Map<string, { ok: number; wrong: number }>();
  for (const r of voteRows) counts.set(r.id, { ok: 0, wrong: 0, ...counts.get(r.id), [r.value]: r.n });
  const status = (id: string) => voteStatus(counts.get(id)?.ok ?? 0, counts.get(id)?.wrong ?? 0);
  const candBy = new Map<string, { id: string; title: string; r: MatchResult | null }[]>();
  for (const j of jobRows) if (j.companyId) candBy.set(j.companyId, [...(candBy.get(j.companyId) ?? []), { id: j.id, title: j.title, r: j.result as MatchResult | null }]);
  const evBy = new Map(evRows.map((e) => [e.id, e.ev]));
  const needsProfile = scored && page20.some((c) => !candBy.has(c.id));
  const prof = needsProfile ? await getScoreProfile(me) : null;
  const rows: FirmRow[] = page20.map((c) => {
    const js = candBy.get(c.id) ?? [];
    const verified = status(c.id) === "verified";
    // İlanı puan kümesinde olan firma: en iyi ilan puanı (+0,5 doğrulandıysa). Olmayan ("Tümü"): ad + kanıt metninden ilansız puan (yalnız gösterilen firmalar; sıralamayı etkilemez).
    // shortcut: ilansız firmalar puanlı firmaların arkasında n (açık ilan) sırasıyla dizilir; ilansız puanı (en çok 7) yalnız rozettir.
    const fs = !scored ? null : js.length ? firmFromScored(js, js.map((x) => x.r), verified) : prof ? scoreFirmWithoutJobs(prof, { verified, name: c.name, evidence: evBy.get(c.id) }) : null;
    const at = new Map((fs?.order ?? []).map((id, i) => [id, i]));
    const shownJobs = fs?.order ? [...js].sort((a, b) => at.get(a.id)! - at.get(b.id)!) : js;
    return { ...c, label: companyLabel(c), fs, shownJobs, status: status(c.id) };
  });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  console.info(`[firmalar] ensureFresh ${t1 - t0} ms, liste ${t2 - t1} ms, ayrıntı ${Date.now() - t2} ms (${rows.length}/${total})`);
  return { rows, total, pages, scored };
}
