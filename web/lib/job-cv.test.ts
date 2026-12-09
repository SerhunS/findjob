import assert from "node:assert/strict";
import { test } from "node:test";
import postgres from "postgres";

// DB entegrasyonu: ilana özel CV kurulur; gerçekler (onaylı "Var" beceri hariç) değişmez, uyarlama yalnız job_cv'de yaşar, AI ile uyarlama tam 1 işlem sayar.
const url = process.env.TEST_DATABASE_URL;
const DESC = "Backend geliştirici arıyoruz.\n\nAranan Nitelikler:\n- Python ve Docker bilgisi\n- Kafka deneyimi\n";

test("buildJobCv: AI ile uyarlama 1 işlem; gerçekler aynı; yeniden yazılan madde ve işaretler; AI olmadan yalnız sıralama, hak düşmez", { skip: !url }, async () => {
  const client = postgres(url!, { max: 1, prepare: false, onnotice: () => {} });
  process.env.DATABASE_URL = url;
  const keep = { base: process.env.AI_BASE_URL, fx: process.env.AI_FIXTURES };
  process.env.AI_BASE_URL = "http://ai.invalid/v1";
  process.env.AI_FIXTURES = "1";
  const { buildJobCv } = await import("./job-cv");
  const { closeDb } = await import("../db");
  const U = "jcv-user";
  const J = "jcv-job";
  const facts = [
    ["summary", { text: "Backend developer who builds APIs." }],
    ["experience", { company: "Acme", title: "Intern", start: "2025-01", end: "", bullets: ["Wrote scripts for reports", "Built Python API services"], tech: ["Git", "Python"] }],
    ["project", { name: "Queue", description: "Message queue service", bullets: ["Handled messages"], tech: ["Kafka", "Docker"] }],
    ["skill", { category: "Tools", items: ["Git", "Docker"] }],
  ] as const;
  const snap = async () => JSON.stringify(await client`select id, kind, data, sort from fact where user_id = ${U} order by id`);
  try {
    await client`delete from job_cv where user_id = ${U}`;
    await client`delete from fact where user_id = ${U}`;
    await client`delete from profile where user_id = ${U}`;
    await client`delete from "user" where id = ${U}`;
    await client`delete from job where id = ${J}`;
    await client`insert into "user" (id, name, email) values (${U}, 'Test Kişi', 'jcv-user@example.com')`;
    await client`insert into profile (user_id, seniority, fields) values (${U}, ${["junior"]}, ${["backend"]})`;
    await client`insert into job (id, source, external_id, url, title, seniority, fields, description, first_seen_at) values (${J}, 'remotive', ${J}, 'u', 'Backend Developer', 'junior', ${["backend"]}, ${DESC}, now())`;
    for (const [i, [kind, data]] of facts.entries()) await client`insert into fact (id, user_id, kind, data, sort, created_at) values (${`jf${i}`}, ${U}, ${kind}, ${JSON.stringify(data)}::jsonb, ${i}, now() + ${i} * interval '1 second')`;
    const before = await snap();

    // AI ile: fixture yazımı (ağsız). 1 işlem düşer, gerçekler aynı kalır.
    const r = await buildJobCv(U, J, [], true);
    assert.ok("result" in r, JSON.stringify(r));
    const { cv, general, marks } = r.result;
    assert.equal(await snap(), before);
    const [prof] = await client`select ai_count from profile where user_id = ${U}`;
    assert.equal(prof.ai_count, 1); // birkaç model çağrısı olsa da tek işlem
    const q = cv.projects.find((p) => p.name === "Queue")!;
    assert.equal(q.bullets[0], "Message queue service, using Kafka"); // ilgili madde öne, kayıttaki Kafka ile
    assert.ok(marks.text?.includes("Message queue service, using Kafka"));
    assert.match(cv.summary, /Hands-on experience with/);
    assert.equal(general.projects[0].bullets[0], "Message queue service");
    assert.equal(general.summary, "Backend developer who builds APIs.");
    assert.equal(cv.experience[0].tech?.split(", ")[0], "Python"); // teknoloji sırası: ilgili önce
    assert.ok(!JSON.stringify(cv).includes("Kubernetes"));
    assert.ok(r.result.breakdown.some((l) => l.text === "maddeler ilana göre uyarlandı"));
    const [saved] = await client`select content from job_cv where user_id = ${U} and job_id = ${J}`;
    assert.equal(saved.content.projects.find((p: { name: string }) => p.name === "Queue").bullets[0], "Message queue service, using Kafka");

    // AI istenmediyse: yalnız sıra, metin aynı, hak düşmez, not var.
    const r2 = await buildJobCv(U, J, [], false);
    assert.ok("result" in r2);
    assert.deepEqual(r2.result.marks.text, []);
    assert.equal(r2.result.cv.summary, general.summary);
    assert.ok(r2.result.note);
    assert.equal((await client`select ai_count from profile where user_id = ${U}`)[0].ai_count, 1);
    assert.equal(await snap(), before);
  } finally {
    await client`delete from job_cv where user_id = ${U}`;
    await client`delete from fact where user_id = ${U}`;
    await client`delete from profile where user_id = ${U}`;
    await client`delete from "user" where id = ${U}`;
    await client`delete from job where id = ${J}`;
    await client.end();
    await closeDb();
    if (keep.base === undefined) delete process.env.AI_BASE_URL;
    else process.env.AI_BASE_URL = keep.base;
    if (keep.fx === undefined) delete process.env.AI_FIXTURES;
    else process.env.AI_FIXTURES = keep.fx;
  }
});
