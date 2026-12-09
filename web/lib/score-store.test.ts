import assert from "node:assert/strict";
import { test } from "node:test";
import postgres from "postgres";
import { hashInputs } from "./score-store";

const facts = [{ id: "a", updatedAt: new Date(1000) }];
const base = { profile: { seniority: ["junior"], fields: ["backend"] }, facts, weights: { skills: 35 } };

test("hashInputs: aynı girdi aynı özet; profil, gerçek, ağırlık ya da sürüm değişince farklı; gerçek sırası etkilemez", () => {
  const h = hashInputs(base);
  assert.equal(hashInputs({ ...base, facts: [...facts] }), h);
  assert.notEqual(hashInputs({ ...base, profile: { seniority: ["mid"], fields: ["backend"] } }), h);
  assert.notEqual(hashInputs({ ...base, facts: [{ id: "a", updatedAt: new Date(2000) }] }), h);
  assert.notEqual(hashInputs({ ...base, facts: [] }), h);
  assert.notEqual(hashInputs({ ...base, weights: { skills: 40 } }), h);
  assert.notEqual(hashInputs(base, 999), h);
  const two = [{ id: "a", updatedAt: new Date(1) }, { id: "b", updatedAt: new Date(2) }];
  assert.equal(hashInputs({ ...base, facts: two }), hashInputs({ ...base, facts: [...two].reverse() }));
});

const url = process.env.TEST_DATABASE_URL;
test("DB: kayıtlı puan canlı scoreJobs ile aynı; eskime özetle; sayfalama puana göre sıralı", { skip: !url }, async () => {
  process.env.DATABASE_URL = url;
  const { db, closeDb } = await import("../db");
  const { ensureFresh, computeUserScores } = await import("./score-store");
  const { searchJobs, parseJobParams, getProfileDefaults, PAGE_SIZE } = await import("./job-query");
  const { scoreJobs } = await import("./score");
  const { getScoreProfile } = await import("./score-data");
  const { userJobScore, userScoreState } = await import("../db/schema");
  const { eq } = await import("drizzle-orm");
  const client = postgres(url!, { max: 1, prepare: false, onnotice: () => {} });
  const U = "ss-user";
  try {
    await client`delete from job where id like 'ss-%'`;
    await client`delete from "user" where id = ${U}`;
    await client`insert into "user" (id, name, email, role) values (${U}, 'SS', 'ss@test.local', 'member')`;
    await client`insert into profile (user_id, seniority, fields, remote_ok, onboarding_step) values (${U}, '{junior,mid}', '{backend}', true, 3)`;
    await client`insert into fact (id, user_id, kind, data, sort) values ('ss-f1', ${U}, 'skill', ${client.json({ category: "Dil", items: ["Python", "SQL", "Docker"] })}, 0)`;
    const techs = ["Python", "Java", "React", "Docker", "SQL", "Kubernetes", "Go"];
    for (let i = 0; i < 45; i++) {
      const sen = ["junior", "mid", "senior", "intern"][i % 4];
      await client`insert into job (id, source, external_id, url, title, company_name, seniority, fields, description, first_seen_at)
        values (${`ss-${i}`}, 'remotive', ${`ss-${i}`}, 'u', ${`Backend Developer ${i}`}, 'Acme', ${sen}, '{backend}', ${`Requirements:\n- ${techs[i % 7]}\n- ${techs[(i * 3) % 7]}\n- 2+ years of experience`}, now() - ${i} * interval '1 hour')`;
    }
    const now = new Date();
    const r = await computeUserScores(U, { now });
    assert.ok(r && r.count >= 45 * 0.5);

    // Kayıtlı puan = aynı kümede canlı hesap
    const stored = await db.select().from(userJobScore).where(eq(userJobScore.userId, U));
    const sp = (await getScoreProfile(U))!;
    const rows = await client`select id, title, left(description, 4000) description, fields, seniority, remote, posted_at "postedAt", first_seen_at "firstSeenAt", source from job where id = any(${stored.map((s) => s.jobId)})`;
    const live = scoreJobs(sp, rows.map((x) => ({ ...(x as never as Record<string, unknown>) }) as never), now);
    const at = new Map(rows.map((x, i) => [x.id as string, live[i]]));
    for (const s of stored) assert.equal(s.score, at.get(s.jobId)?.total0to100 ?? null, s.jobId);
    assert.equal(stored.length, 23, "yalnız profil kümesi (junior/mid) saklanır");
    assert.ok(stored.every((s) => s.result && s.score !== null));

    // Eskime: değişmediyse hesaplanmaz; gerçek değişince hesaplanır
    const stamp = async () => (await db.select().from(userScoreState).where(eq(userScoreState.userId, U)))[0].computedAt.getTime();
    const t0 = await stamp();
    await new Promise((x) => setTimeout(x, 15));
    assert.equal(await ensureFresh(U), true);
    assert.equal(await stamp(), t0);
    await client`update fact set updated_at = now() + interval '1 second' where id = 'ss-f1'`;
    await ensureFresh(U);
    assert.ok((await stamp()) > t0);
    assert.equal(await ensureFresh("ss-yok"), false);

    // Sayfalama: puana göre azalan, sayfa 20, sayfalar çakışmaz
    const f = parseJobParams({ sekme: "tumu" }, await getProfileDefaults(U));
    const p1 = await searchJobs({ ...f, page: 1 }, U, now, true);
    const p2 = await searchJobs({ ...f, page: 2 }, U, now, true);
    assert.equal(PAGE_SIZE, 20);
    assert.ok(p1.rows.length <= 20 && p1.rows.length > 0);
    const scores = [...p1.rows, ...p2.rows].map((x) => x.score?.total0to100 ?? -1);
    assert.deepEqual(scores, [...scores].sort((a, b) => b - a));
    assert.equal(new Set([...p1.rows, ...p2.rows].map((x) => x.job.id)).size, p1.rows.length + p2.rows.length);
    assert.equal(p1.pages, Math.ceil(p1.total / 20));
  } finally {
    await client`delete from job where id like 'ss-%'`;
    await client`delete from "user" where id = ${U}`;
    await client.end();
    await closeDb();
  }
});

test("DB: kayıtlı puan (scoreSet), canlı yedek (scoreJobs) ve eşleşme raporu aynı sayıları verir; saklı yapay zekâ analizi istekleri belirler", { skip: !url }, async () => {
  process.env.DATABASE_URL = url;
  const { db, closeDb } = await import("../db");
  const { computeUserScores } = await import("./score-store");
  const { getMatchReport } = await import("./score-data");
  const { loadAnalyses } = await import("./job-analysis-db");
  const { ANALYSIS_VERSION, contentHash, rulesAnalysis } = await import("./job-analysis");
  const { scoreJobs } = await import("./score");
  const { getScoreProfile } = await import("./score-data");
  const { userJobScore } = await import("../db/schema");
  const { eq } = await import("drizzle-orm");
  const client = postgres(url!, { max: 1, prepare: false, onnotice: () => {} });
  const U = "ss2-user";
  try {
    await client`delete from job where id like 'ss2-%'`;
    await client`delete from "user" where id = ${U}`;
    await client`insert into "user" (id, name, email, role) values (${U}, 'SS2', 'ss2@test.local', 'member')`;
    await client`insert into profile (user_id, seniority, fields, remote_ok, onboarding_step) values (${U}, '{intern,new_grad,junior,mid,senior}', '{backend}', true, 3)`;
    await client`insert into fact (id, user_id, kind, data, sort) values ('ss2-f1', ${U}, 'skill', ${client.json({ category: "Dil", items: ["Python", "Docker"] })}, 0)`;
    await client`insert into fact (id, user_id, kind, data, sort) values ('ss2-f2', ${U}, 'education', ${client.json({ school: "X", degree: "Bilgisayar Mühendisliği, Lisans" })}, 1)`;
    const ids = ["ss2-0", "ss2-1", "ss2-2"];
    const desc = (i: number) => `Aranan Nitelikler:\n- Python ve Docker bilgisi\n- ${["Kafka", "Redis", "Kubernetes"][i]} deneyimi\n- Lisans mezunu`;
    for (const [i, id] of ids.entries())
      await client`insert into job (id, source, external_id, url, title, company_name, seniority, fields, description, first_seen_at) values (${id}, 'remotive', ${id}, 'u', ${`Backend Developer ${i}`}, 'Acme', 'junior', '{backend}', ${desc(i)}, now() - ${i} * interval '1 hour')`;
    // ss2-1: saklı yapay zekâ analizi (istekler kuraldan farklı: Haskell zorunlu); ss2-0: saklı kural analizi; ss2-2: analiz yok (canlı kural analizi).
    const [r1] = await client`select title, description from job where id = 'ss2-1'`;
    const base = rulesAnalysis({ title: r1.title, description: r1.description, source: "remotive" });
    const ai = { ...base, requirements: [{ kind: "skill", text: "Haskell", quote: "Redis deneyimi", must: true }, { kind: "skill", text: "Python", quote: "Python ve Docker bilgisi", must: true, skillIds: base.rules.required.slice(0, 1) }, { kind: "experience", text: "5+ yıl deneyim", quote: "Redis deneyimi", must: true, years: 5 }] };
    await client`insert into job_analysis (job_id, version, source, content_hash, data) values ('ss2-1', ${ANALYSIS_VERSION}, 'ai', ${contentHash(r1.title, r1.description)}, ${client.json(ai as never)})`;
    const [r0] = await client`select title, description from job where id = 'ss2-0'`;
    await client`insert into job_analysis (job_id, version, source, content_hash, data) values ('ss2-0', ${ANALYSIS_VERSION}, 'rules', ${contentHash(r0.title, r0.description)}, ${client.json(rulesAnalysis({ title: r0.title, description: r0.description, source: "remotive" }) as never)})`;

    const now = new Date();
    await computeUserScores(U, { now });
    const stored = new Map((await db.select().from(userJobScore).where(eq(userJobScore.userId, U))).filter((s) => ids.includes(s.jobId)).map((s) => [s.jobId, s]));
    assert.equal(stored.size, 3);
    assert.ok([...stored.values()].every((s) => (s.result as { requirements?: unknown }).requirements === undefined), "kayıtlı puanda istek satırı yok");

    // Canlı yedek: aynı analizlerle, aynı kümede.
    const sp = (await getScoreProfile(U))!;
    const rows = await client`select id, title, description, fields, seniority, remote, posted_at "postedAt", first_seen_at "firstSeenAt", source from job where id = any(${ids})`;
    const an = await loadAnalyses(db, ids);
    assert.equal(an.get("ss2-1")!.source, "ai");
    const live = scoreJobs(sp, rows.map((x) => ({ ...(x as never as Record<string, unknown>) }) as never), now, an);
    const liveById = new Map(rows.map((x, i) => [x.id as string, live[i]!]));
    // Kayıtlı küme ss2- dışı açık ilan içeriyorsa BM25 farklı olabilir; o zaman metin bileşeni hariç karşılaştırılır.
    const [{ n: others }] = await client`select count(*)::int as n from job where closed_at is null and id not like 'ss2-%'`;
    const same = (a: { components: Record<string, number>; total0to100: number }, b: typeof a) => {
      if (others === 0) assert.equal(a.total0to100, b.total0to100);
      assert.deepEqual({ ...a.components, text: 0 }, { ...b.components, text: 0 });
    };
    for (const id of ids) {
      const s = stored.get(id)!.result as ReturnType<typeof scoreJobs>[number] & object;
      same(s, liveById.get(id)!);
      const report = (await getMatchReport(U, id, now))!;
      same(s, report.result!);
      assert.equal(s.confidence, report.result!.confidence);
      assert.deepEqual(s.matched, report.result!.matched);
      assert.deepEqual(s.missing, report.result!.missing);
      assert.ok(report.result!.requirements!.length > 0);
    }
    // Yapay zekâ analizi: Haskell zorunlu ve eksik, deneyim 5 yıl istenir; kural analizindeki Redis/Kafka istekleri sayılmaz.
    const ai1 = (await getMatchReport(U, "ss2-1", now))!.result!;
    assert.deepEqual(ai1.missing.required, ["Haskell"]);
    assert.equal(ai1.confidence, "normal"); // 3 istek + yapay zekâ
    assert.equal(ai1.experience.requiredYears, 5);
    assert.equal((await getMatchReport(U, "ss2-0", now))!.result!.confidence, "low"); // kural analizi
    assert.ok((await getMatchReport(U, "ss2-0", now))!.result!.requirements!.some((l) => l.kind === "education" && l.status === "ok"));
  } finally {
    await client`delete from job where id like 'ss2-%'`;
    await client`delete from "user" where id = ${U}`;
    await client.end();
    await closeDb();
  }
});
