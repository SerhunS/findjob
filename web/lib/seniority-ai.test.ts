import assert from "node:assert/strict";
import { test } from "node:test";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { BATCH, budgetLeft, chunk, classifySeniorityAI, runSeniorityAI, utcDayStart, validateResults, type AiJob, type Chat } from "./seniority-ai";

const J = (id: string, description: string | null = "d"): AiJob => ({ id, title: "Dev", description, companyName: "Acme" });
const fake = (results: unknown): Chat => async () => ({ results });

test("doğrulama: yalnız girdi kimlikleri, izinli seviye, 0..1 güven", () => {
  const out = validateResults(
    { results: [
      { id: "a", seniority: "mid", confidence: 0.9, reason: "3 yıl" },
      { id: "zzz", seniority: "mid", confidence: 0.9 }, // girdide yok
      { id: "b", seniority: "guru", confidence: 0.9 }, // izinsiz seviye
      { id: "c", seniority: "senior", confidence: 1.5 }, // aralık dışı
      { id: "d", seniority: "junior", confidence: "0.9" }, // sayı değil
      { id: "a", seniority: "senior", confidence: 0.9 }, // tekrar
      { id: "e", seniority: "unknown", confidence: 0.2 },
    ] },
    ["a", "b", "c", "d", "e"].map((x) => J(x)),
  );
  assert.deepEqual(out.map((r) => r.id), ["a", "e"]);
  assert.equal(validateResults("saçma", [J("a")]).length, 0);
  assert.equal(validateResults({ results: "x" }, [J("a")]).length, 0);
});

test("yalnız başlıklı ilanda güven 0.7 ile sınırlı", () => {
  const [r] = validateResults({ results: [{ id: "a", seniority: "senior", confidence: 0.95 }] }, [J("a", null)]);
  assert.equal(r.confidence, 0.7);
});

test("classify: istek hatası null, geçerli ama boş []", async () => {
  assert.equal(await classifySeniorityAI([J("a")], async () => null), null);
  assert.equal(await classifySeniorityAI([J("a")], async () => ({ foo: 1 })), null);
  assert.deepEqual(await classifySeniorityAI([J("a")], fake([])), []);
});

test("classify: açıklama 2500 karaktere kısaltılır, istem yalnız JSON ister", async () => {
  let sent = "";
  await classifySeniorityAI([J("a", "x".repeat(9000))], async (o) => ((sent = o.user), { results: [] }));
  assert.equal(JSON.parse(sent)[0].description.length, 2500);
});

test("parti bölme ve günlük sınır sayımı", () => {
  assert.deepEqual(chunk(Array.from({ length: 23 }, (_, i) => i), BATCH).map((c) => c.length), [10, 10, 3]);
  assert.equal(budgetLeft(300, 120), 180);
  assert.equal(budgetLeft(300, 300), 0);
  assert.equal(budgetLeft(300, 500), 0);
  assert.equal(budgetLeft(300, 0, 50), 50);
  assert.equal(utcDayStart(Date.UTC(2026, 11, 6, 15)).toISOString(), "2026-12-06T00:00:00.000Z");
});

test("AI ortamı yoksa adım atlanır, çökmez", async () => {
  const keep = process.env.AI_BASE_URL;
  delete process.env.AI_BASE_URL;
  const r = await runSeniorityAI(null as never);
  assert.equal(r.skipped, "ai-yok");
  if (keep) process.env.AI_BASE_URL = keep;
});

const url = process.env.TEST_DATABASE_URL;
test("DB: sıra, ezmeme, eşik, önbellek, günlük sınır", { skip: !url }, async () => {
  const client = postgres(url!, { max: 1, prepare: false, onnotice: () => {} });
  const d = drizzle(client);
  const mk = async (id: string, o: { seniority?: string; source?: string | null; desc?: string | null; src?: string; closed?: boolean; aiAt?: string; fields?: string[] } = {}) =>
    client`insert into job (id, source, external_id, url, title, seniority, seniority_source, description, closed_at, seniority_ai_at, fields)
      values (${id}, ${o.src ?? "remotive"}, ${id}, 'u', 'Dev', ${o.seniority ?? "unknown"}, ${o.source ?? null}, ${o.desc === undefined ? "açıklama" : o.desc}, ${o.closed ? new Date().toISOString() : null}, ${o.aiAt ?? null}, ${o.fields ?? []})`;
  try {
    await client`delete from job where id like 'sai-%'`;
    await mk("sai-ok");
    await mk("sai-low");
    await mk("sai-user", { seniority: "senior", source: "user" });
    await mk("sai-field", { source: "field" }); // unknown ama kaynak field: sorulmaz
    await mk("sai-closed", { closed: true });
    await mk("sai-nodesc", { desc: null }); // kariyer.net değil, açıklamasız: sorulmaz
    await mk("sai-kn", { src: "kariyer.net", desc: null }); // yalnız başlık: sorulur, tavan 0.7
    await mk("sai-cached", { aiAt: new Date().toISOString() });
    await mk("sai-old", { aiAt: new Date(Date.now() - 31 * 86_400_000).toISOString() });
    const asked: string[] = [];
    const chat: Chat = async (o) => {
      const ids = (JSON.parse(o.user) as { id: string }[]).map((x) => x.id).filter((x) => x.startsWith("sai-"));
      asked.push(...ids);
      return { results: ids.map((id) => ({ id, seniority: id === "sai-low" ? "senior" : "junior", confidence: id === "sai-low" ? 0.6 : 0.95, reason: "t" })).concat([{ id: "sai-user", seniority: "junior", confidence: 1, reason: "" } as never]) };
    };
    process.env.AI_SENIORITY_DAILY = "100000";
    const dry = await runSeniorityAI(d, { chat, apply: false });
    assert.equal(dry.written, 0);
    assert.equal((await client`select count(*)::int n from job where id like 'sai-%' and seniority_ai_at is not null`)[0].n, 2); // yalnız önceden önbelleklenenler (cached, old)
    asked.length = 0;
    await runSeniorityAI(d, { chat });
    assert.deepEqual(new Set(asked.filter((x) => ["sai-ok", "sai-low", "sai-kn", "sai-old"].includes(x))), new Set(["sai-ok", "sai-low", "sai-kn", "sai-old"]));
    for (const x of ["sai-user", "sai-field", "sai-closed", "sai-nodesc", "sai-cached"]) assert.ok(!asked.includes(x), x);
    const row = async (id: string) => (await client`select seniority, seniority_source s, seniority_confidence c, seniority_ai_at a from job where id = ${id}`)[0];
    assert.deepEqual([(await row("sai-ok")).seniority, (await row("sai-ok")).s], ["junior", "ai"]);
    assert.equal((await row("sai-kn")).c, 0.7);
    assert.equal((await row("sai-low")).seniority, "unknown"); // eşik altı yazılmaz
    assert.ok((await row("sai-low")).a); // ama sorulduğu kaydedilir
    assert.deepEqual([(await row("sai-user")).seniority, (await row("sai-user")).s], ["senior", "user"]);
    // Önbellek: ikinci koşuda hiçbiri tekrar sorulmaz. Günlük sınır: dolunca sorulmaz.
    asked.length = 0;
    await mk("sai-new");
    await runSeniorityAI(d, { chat });
    assert.deepEqual(asked.filter((x) => x.startsWith("sai-")), ["sai-new"]);
    process.env.AI_SENIORITY_DAILY = "1";
    await mk("sai-new2");
    asked.length = 0;
    const r = await runSeniorityAI(d, { chat });
    assert.equal(r.skipped, "sinir");
    assert.equal(asked.length, 0);
  } finally {
    delete process.env.AI_SENIORITY_DAILY;
    await client`delete from job where id like 'sai-%'`;
    await client.end();
  }
});
