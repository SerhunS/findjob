import assert from "node:assert/strict";
import { test } from "node:test";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { ANALYSIS_VERSION, contentHash } from "./job-analysis";
import { analyseAI, analyseRules, analysisCounts, dailyCap, loadAnalyses, loadAnalysis } from "./job-analysis-db";
import { FIXTURES } from "./ai/skills/job-analysis/fixtures";

test("dailyCap: AI_ANALYSIS_DAILY (vars. 300)", () => {
  const keep = process.env.AI_ANALYSIS_DAILY;
  delete process.env.AI_ANALYSIS_DAILY;
  assert.equal(dailyCap(), 300);
  process.env.AI_ANALYSIS_DAILY = "12";
  assert.equal(dailyCap(), 12);
  process.env.AI_ANALYSIS_DAILY = "x";
  assert.equal(dailyCap(), 300);
  if (keep) process.env.AI_ANALYSIS_DAILY = keep;
  else delete process.env.AI_ANALYSIS_DAILY;
});

test("AI ortamı yoksa YZ adımı atlanır, çökmez", async () => {
  const keep = process.env.AI_BASE_URL;
  delete process.env.AI_BASE_URL;
  assert.equal((await analyseAI(null as never)).skipped, "ai-yok");
  if (keep) process.env.AI_BASE_URL = keep;
});

const url = process.env.TEST_DATABASE_URL;
test("DB: kural analizi, bayatlama, YZ sırası (profile uyanlar), günlük sınır, hata işaretleme", { skip: !url }, async () => {
  const client = postgres(url!, { max: 1, prepare: false, onnotice: () => {} });
  const d = drizzle(client);
  const gida = FIXTURES[0];
  const node = FIXTURES[1];
  const mk = (id: string, o: { title?: string; desc?: string | null; fields?: string[]; seniority?: string; closed?: boolean; at?: string } = {}) =>
    client`insert into job (id, source, external_id, url, title, seniority, fields, description, closed_at, first_seen_at)
      values (${id}, 'remotive', ${id}, 'u', ${o.title ?? node.title}, ${o.seniority ?? "senior"}, ${o.fields ?? ["backend"]}, ${o.desc === undefined ? node.description : o.desc}, ${o.closed ? new Date().toISOString() : null}, ${o.at ?? new Date().toISOString()})`;
  const asked: string[] = [];
  const chat = async (o: { user: string }) => {
    asked.push(o.user.split("\n")[0]);
    return { requirements: [{ kind: "skill", text: "Node.js", quote: "Aranan Nitelikler", must: true }], responsibilities: [], occupation: "Backend Developer", isSoftware: true, fields: ["backend"], seniority: "senior" };
  };
  const state = async (id: string) => (await client`select source, ai_at, version, content_hash from job_analysis where job_id = ${id}`)[0];
  try {
    await client`delete from job where id like 'ja-%'`;
    await client`delete from profile where user_id = 'ja-user'`;
    await client`delete from "user" where id = 'ja-user'`;
    await client`insert into "user" (id, name, email) values ('ja-user', 'x', 'ja-user@example.com')`;
    await client`insert into profile (user_id, seniority, fields) values ('ja-user', ${["senior"]}, ${["backend"]})`;
    await mk("ja-match-new"); // profile uyar, en yeni
    await mk("ja-match-old", { at: "2026-01-01" });
    await mk("ja-other-field", { fields: [], title: gida.title, desc: gida.description }); // alan uymaz
    await mk("ja-other-level", { seniority: "junior" }); // seviye uymaz
    await mk("ja-short", { desc: "Kısa ilan." }); // önemsiz: YZ yok
    await mk("ja-nodesc", { desc: null });
    await mk("ja-closed", { closed: true });

    // 1) Kural analizi: yalnız açık ilanlar, hepsine
    const r = await analyseRules(d);
    assert.ok(r.written >= 6);
    for (const id of ["ja-match-new", "ja-match-old", "ja-other-field", "ja-other-level", "ja-short", "ja-nodesc"]) assert.equal((await state(id)).source, "rules", id);
    assert.equal(await state("ja-closed"), undefined);
    const st = await state("ja-match-new");
    assert.equal(st.version, ANALYSIS_VERSION);
    assert.equal(st.content_hash, contentHash(node.title, node.description)); // SQL md5 = JS contentHash
    const loaded = await loadAnalysis(d, "ja-match-new");
    assert.equal(loaded?.source, "rules");
    assert.ok(loaded!.data.rules.required.length > 0);
    assert.equal((await loadAnalyses(d, ["ja-match-new", "ja-nodesc", "yok"])).size, 2);
    assert.equal((await analyseRules(d)).written, 0); // ikinci koşu: yazılacak yok

    // 2) İçerik değişince bayatlar ve yeniden yazılır
    await client`update job set description = ${node.description + "\n- Go bilgisi"} where id = 'ja-match-old'`;
    assert.equal((await analysisCounts(d)).missing >= 1, true);
    assert.equal((await analyseRules(d)).written, 1);
    assert.equal((await state("ja-match-old")).content_hash, contentHash(node.title, node.description + "\n- Go bilgisi"));

    // 3) YZ: sınır hepsini karşılamazsa yalnız profile uyanlar (yeni önce); sınır 1 -> yalnız en yeni eşleşen
    process.env.AI_ANALYSIS_DAILY = "1";
    const one = await analyseAI(d, { chat, until: undefined });
    assert.equal(one.asked, 1);
    assert.equal((await state("ja-match-new")).source, "ai");
    assert.equal((await state("ja-other-field")).source, "rules");
    const ai = await loadAnalysis(d, "ja-match-new");
    assert.equal(ai?.data.occupation, "Backend Developer");
    assert.ok(ai!.data.rules.required.length > 0); // puanlama girdileri YZ yükseltmesinde korunur
    // Bugün sayılan sınır doldu
    assert.equal((await analyseAI(d, { chat })).skipped, "sinir");

    // 4) Sınır genişleyince: eşleşen kalan(ja-match-old); sınır tüm adayları karşılıyorsa diğerleri de (önemsiz/kapalı hariç)
    process.env.AI_ANALYSIS_DAILY = "100000";
    asked.length = 0;
    await analyseAI(d, { chat });
    assert.equal((await state("ja-match-old")).source, "ai");
    assert.equal((await state("ja-other-field")).source, "ai"); // hak yetiyor
    assert.equal((await state("ja-short")).source, "rules"); // önemsiz: sorulmaz
    assert.equal((await state("ja-short")).ai_at, null);
    assert.equal((await state("ja-nodesc")).ai_at, null);

    // 5) Doğrulama hatası işaretlenir (14 gün tekrar sorulmaz), istek hatası işaretlenmez
    await client`update job set description = ${gida.description + "\n- Not"} where id = 'ja-other-level'`;
    await analyseRules(d);
    const badChat = async () => ({ requirements: [{ kind: "skill", text: "Rust", quote: "Rust ile sistem", must: true }], occupation: "x" });
    await analyseAI(d, { chat: badChat });
    const mark = await state("ja-other-level");
    assert.equal(mark.source, "rules");
    assert.ok(mark.ai_at);
    asked.length = 0;
    await analyseAI(d, { chat });
    assert.equal(asked.length, 0); // tekrar sorulmadı
    await client`update job_analysis set ai_at = null where job_id = 'ja-other-level'`;
    await analyseAI(d, { chat: async () => null });
    assert.equal((await state("ja-other-level")).ai_at, null); // istek hatası: işaretlenmedi
    const c = await analysisCounts(d);
    assert.ok(c.ai >= 3 && c.rules >= 2);
  } finally {
    delete process.env.AI_ANALYSIS_DAILY;
    await client`delete from job where id like 'ja-%'`;
    await client`delete from profile where user_id = 'ja-user'`;
    await client`delete from "user" where id = 'ja-user'`;
    await client.end();
  }
});
