// Yerel test veritabanında migration'ları baştan uygular ve şema kurallarını doğrular.
// Üretim/Neon'a ASLA bağlanmaz: yalnızca TEST_DATABASE_URL (varsayılan yerel 54329).
import assert from "node:assert/strict";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const url = process.env.TEST_DATABASE_URL ?? "postgres://postgres@127.0.0.1:54329/findjob_test";
if (!/(127\.0\.0\.1|localhost)/.test(url)) throw new Error("test:db yalnızca yerel veritabanında çalışır");
const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} });

async function rejects(name: string, q: Promise<unknown>, code = "23") {
  try {
    await q;
  } catch (e) {
    assert.ok(String((e as { code?: string }).code).startsWith(code), `${name}: beklenmeyen hata ${String(e)}`);
    console.log(`ok  ${name}`);
    return;
  }
  assert.fail(`${name}: reddedilmedi`);
}

async function main() {
  await sql`drop schema if exists public cascade`;
  await sql`drop schema if exists drizzle cascade`;
  await sql`create schema public`;
  await migrate(drizzle(sql), { migrationsFolder: "./drizzle" });

  await sql`insert into "user" (id, name, email) values ('u1', 'A', 'a@x.com'), ('u2', 'B', 'b@x.com')`;
  const prof = (id: string, sen: string[], fields: string[]) =>
    sql`insert into profile (user_id, seniority, fields) values (${id}, ${sen}, ${fields})`;

  await rejects("all_engineering staj olmadan reddedilir", prof("u1", ["junior"], ["all_engineering"]));
  await rejects("all_engineering başka alanla reddedilir", prof("u1", ["intern"], ["all_engineering", "backend"]));
  await rejects("6 alan reddedilir", prof("u1", ["junior"], ["backend", "frontend", "fullstack", "mobile", "devops", "qa"]));
  await rejects("boş seviye reddedilir", prof("u1", [], ["backend"]));
  await rejects("geçersiz alan reddedilir", prof("u1", ["junior"], ["cooking"]));
  await prof("u1", ["intern"], ["all_engineering"]);
  console.log("ok  intern + all_engineering kabul edilir");

  await sql`insert into vote (id, user_id, target_type, target_id, value) values ('v1', 'u1', 'job', 'j1', 'ok')`;
  await rejects("aynı kullanıcı aynı hedefe ikinci oy", sql`insert into vote (id, user_id, target_type, target_id, value) values ('v2', 'u1', 'job', 'j1', 'wrong')`);
  await sql`delete from "user" where id = 'u1'`;
  const [v] = await sql`select user_id from vote where id = 'v1'`;
  assert.equal(v.user_id, null);
  console.log("ok  hesap silinince oy anonim kalır");
  const [p] = await sql`select count(*)::int as n from profile`;
  assert.equal(p.n, 0);
  console.log("ok  hesap silinince profil gider");
  await sql`insert into vote (id, user_id, target_type, target_id, value) values ('v3', null, 'job', 'j1', 'ok'), ('v4', null, 'job', 'j1', 'ok')`;
  console.log("ok  anonim oylar tekil kısıtına takılmaz");

  const cv = (id: string, field: string) => sql`insert into cv (id, user_id, field, title, content) values (${id}, 'u2', ${field}, 't', '{}')`;
  await cv("c1", "backend");
  await rejects("aynı (kullanıcı, alan) ikinci CV", cv("c2", "backend"));
  await rejects("geçersiz CV alanı", cv("c3", "cooking"));

  const scan = (id: string, day: string) => sql`insert into scan_request (id, user_id, day) values (${id}, 'u2', ${day})`;
  await scan("s1", "2026-12-05");
  await rejects("aynı gün ikinci tarama", scan("s2", "2026-12-05"));
  await scan("s3", "2026-12-06");
  console.log("ok  ertesi gün tarama kabul edilir");

  await rejects("geçersiz ilan seviyesi", sql`insert into job (id, source, external_id, url, title, seniority) values ('j1', 's', 'e', 'u', 't', 'god')`);
  await sql`insert into job (id, source, external_id, url, title) values ('j1', 's', 'e', 'u', 't')`;
  await rejects("aynı (kaynak, dış id) ikinci ilan", sql`insert into job (id, source, external_id, url, title) values ('j2', 's', 'e', 'u', 't')`);
  await sql`insert into application (id, user_id, job_id, cv_id) values ('a1', 'u2', 'j1', 'c1')`;
  await rejects("aynı ilana ikinci başvuru", sql`insert into application (id, user_id, job_id) values ('a2', 'u2', 'j1')`);
  await sql`delete from cv where id = 'c1'`;
  const [a] = await sql`select cv_id from application where id = 'a1'`;
  assert.equal(a.cv_id, null);
  console.log("ok  CV silinince başvuru kalır (cv_id null)");

  console.log("Tüm şema kontrolleri geçti.");
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => sql.end());
