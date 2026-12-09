import assert from "node:assert/strict";
import { test } from "node:test";
import postgres from "postgres";

const url = process.env.TEST_DATABASE_URL;
test("DB: yazılım profilinin puan kümesi ve listeleri Gıda/Elektrik-Elektronik/Makine ilanlarını içermez; gömülü yazılım içerir; isSoftware=false analizi eler; meslek profilde saklanır", { skip: !url }, async () => {
  process.env.DATABASE_URL = url;
  const { db, closeDb } = await import("../db");
  const { computeUserScores, inputHash } = await import("./score-store");
  const { searchJobs, parseJobParams, getProfileDefaults } = await import("./job-query");
  const { userJobScore } = await import("../db/schema");
  const { eq } = await import("drizzle-orm");
  const client = postgres(url!, { max: 1, prepare: false, onnotice: () => {} });
  const U = "pf-user";
  const jobs: [string, string, string[]][] = [
    ["pf-sw", "Gömülü Yazılım Mühendisi", ["embedded"]],
    ["pf-be", "Backend Developer", ["backend"]],
    ["pf-gida", "Gıda Mühendisi", []],
    ["pf-mak", "Makine Mühendisi", []],
    ["pf-ee", "Elektrik Elektronik Mühendisi", []],
    // Eski kural alan vermişti (stale), ama analiz yazılım değil diyor: yine elenir
    ["pf-ee2", "Elektronik Tasarım Mühendisi (PCB)", ["embedded"]],
  ];
  try {
    await client`delete from job where id like 'pf-%'`;
    await client`delete from "user" where id = ${U}`;
    await client`insert into "user" (id, name, email, role) values (${U}, 'PF', 'pf@test.local', 'member')`;
    await client`insert into profile (user_id, seniority, fields, remote_ok, onboarding_step) values (${U}, '{junior}', '{all_engineering}', true, 3)`;
    for (const [id, title, fields] of jobs)
      await client`insert into job (id, source, external_id, url, title, company_name, seniority, fields, description, first_seen_at)
        values (${id}, 'remotive', ${id}, 'u', ${title}, 'Acme', 'junior', ${fields}, 'Requirements: 1 year', now())`;
    await client`insert into job_analysis (job_id, version, source, content_hash, data) values ('pf-ee2', 1, 'ai', 'x', ${client.json({ occupation: "Elektronik Tasarım Mühendisi", isSoftware: false, fields: [] })})`;

    const [p] = await client`select profession from profile where user_id = ${U}`;
    assert.equal(p.profession, "computer_software"); // mevcut satırlar için varsayılan
    assert.ok(await inputHash(U));
    await client`update profile set profession = 'baska' where user_id = ${U}`;
    const h2 = await inputHash(U);
    await client`update profile set profession = 'computer_software' where user_id = ${U}`;
    assert.notEqual(h2, await inputHash(U), "meslek girdi özetine girer");

    await computeUserScores(U);
    const ids = (await db.select({ id: userJobScore.jobId }).from(userJobScore).where(eq(userJobScore.userId, U))).map((r) => r.id).filter((i) => i.startsWith("pf-")).sort();
    assert.deepEqual(ids, ["pf-be", "pf-sw"]);

    const defaults = await getProfileDefaults(U);
    assert.equal(defaults?.profession, "computer_software");
    for (const sekme of ["yeni", "tumu"]) {
      const r = await searchJobs(parseJobParams({ sekme }, defaults), U, new Date(), true);
      assert.deepEqual(r.rows.map((x) => x.job.id).filter((i) => i.startsWith("pf-")).sort(), ["pf-be", "pf-sw"], sekme);
    }
  } finally {
    await client`delete from job where id like 'pf-%'`;
    await client`delete from "user" where id = ${U}`;
    await client.end();
    await closeDb();
  }
});
