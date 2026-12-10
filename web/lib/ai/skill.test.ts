import assert from "node:assert/strict";
import { test } from "node:test";
import { cacheKey, memoryCache, runSkill, type Skill } from "./skill";

type O = { n: number };
const make = (over: Partial<Skill<string, O>> = {}): Skill<string, O> => ({
  name: "t",
  version: 1,
  purpose: "test",
  settings: { temperature: 0, json: true, timeoutMs: 1000, maxInputChars: 50 },
  buildPrompt: (i) => ({ system: "s", user: i }),
  parse: (r) => (typeof (r as { n?: unknown })?.n === "number" ? (r as O) : null),
  validate: (o) => (o.n > 0 ? o : null),
  fallback: () => ({ n: -1 }),
  ...over,
});
const chat = (raw: unknown) => async () => raw;

test("başarı: kaynak ai", async () => {
  const r = await runSkill(make(), "x", { chat: chat({ n: 2 }) });
  assert.deepEqual([r.output, r.source], [{ n: 2 }, "ai"]);
});
test("parse hatası fallback'e düşer", async () => {
  const r = await runSkill(make(), "x", { chat: chat({ n: "a" }) });
  assert.deepEqual([r.output, r.source], [{ n: -1 }, "fallback"]);
});
test("validate hatası fallback'e düşer", async () => {
  const r = await runSkill(make(), "x", { chat: chat({ n: 0 }) });
  assert.equal(r.source, "fallback");
});
test("ağ hatası (null), fırlatma ve aşırı uzun girdi fallback'e düşer", async () => {
  assert.equal((await runSkill(make(), "x", { chat: chat(null) })).source, "fallback");
  assert.equal((await runSkill(make(), "x", { chat: async () => { throw new Error("boom"); } })).source, "fallback");
  assert.equal((await runSkill(make(), "y".repeat(51), { chat: chat({ n: 1 }) })).source, "fallback");
});
test("AI kapalıyken sohbet çağrılmaz", async () => {
  let called = false;
  const r = await runSkill(make(), "x", { available: false, chat: async () => ((called = true), { n: 1 }) });
  assert.deepEqual([r.source, called], ["fallback", false]);
  const prev = process.env.AI_BASE_URL;
  delete process.env.AI_BASE_URL;
  assert.equal((await runSkill(make(), "x")).source, "fallback");
  if (prev) process.env.AI_BASE_URL = prev;
});
test("fixture modu: sabit çıktı; fixture null ise fallback", async () => {
  let called = false;
  const chatSpy = async () => ((called = true), { n: 9 });
  const s = make({ fixture: () => ({ n: 7 }) });
  const r = await runSkill(s, "x", { fixtures: true, chat: chatSpy });
  assert.deepEqual([r.output, r.source, called], [{ n: 7 }, "fixture", false]);
  assert.equal((await runSkill(make({ fixture: () => null }), "x", { fixtures: true })).source, "fallback");
  assert.equal((await runSkill(make(), "x", { fixtures: true, chat: chat({ n: 3 }) })).source, "ai"); // fixture tanımı yok
});
test("önbellek: ikinci çağrı ağa gitmez; sürüm/girdi anahtarı değiştirir", async () => {
  const cache = memoryCache();
  let calls = 0;
  const c = async () => (calls++, { n: 5 });
  const a = await runSkill(make(), "x", { chat: c, cache });
  const b = await runSkill(make(), "x", { chat: c, cache });
  assert.deepEqual([calls, a.cached, b.cached, b.output], [1, undefined, true, { n: 5 }]);
  await runSkill(make({ version: 2 }), "x", { chat: c, cache });
  await runSkill(make(), "z", { chat: c, cache });
  assert.equal(calls, 3);
  assert.notEqual(cacheKey("t", 1, "x"), cacheKey("t", 2, "x"));
  // başarısız sonuç önbelleğe yazılmaz
  const c2 = memoryCache();
  await runSkill(make(), "q", { chat: chat({ n: 0 }), cache: c2 });
  assert.equal(await c2.get(cacheKey("t", 1, "q")), undefined);
});

test("maskPii: modele gizlenmiş metin gider, çıktıdaki yer tutucu geri açılır", async () => {
  type E = { email: string };
  const sk: Skill<string, E> = {
    name: "m", version: 1, purpose: "t", maskPii: true,
    settings: { temperature: 0, json: true, timeoutMs: 1000, maxInputChars: 500 },
    buildPrompt: (i) => ({ system: "s", user: i }),
    parse: (r) => r as E,
    validate: (o, i) => (i.includes(o.email) ? o : null),
    fallback: () => null,
  };
  let sent = "";
  const r = await runSkill(sk, "Ali ali@x.io 0532 123 45 67", { chat: async (o) => ((sent = o.user), { email: "[EPOSTA_1]" }) });
  assert.equal(sent, "Ali [EPOSTA_1] [TEL_2]");
  assert.deepEqual([r.output, r.source], [{ email: "ali@x.io" }, "ai"]);
});
