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
