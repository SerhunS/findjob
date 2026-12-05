import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { aiAvailable, extractWithAi, validateAiOutput } from "./cv-ai";

const SRC = `Acme Software - Backend Developer
Jun 2022 - Present
Built REST APIs with Node.js and reduced response time
Skills: TypeScript, Python
Languages: English (B2)`;

afterEach(() => {
  delete process.env.AI_BASE_URL;
  delete process.env.AI_API_KEY;
  delete process.env.AI_MODEL;
});

test("doğrulama: kaynakta olmayan şirket/beceri/dil uydurması atılır", () => {
  const out = validateAiOutput(
    {
      items: [
        { kind: "experience", data: { company: "Acme Software", title: "Backend Developer", start: "2022-06", end: "", bullets: ["Built REST APIs with Node.js"] } },
        { kind: "experience", data: { company: "Google", title: "Backend Developer", start: "2020-01", end: "", bullets: [] } }, // uydurma
        { kind: "experience", data: { company: "Acme Software", title: "Backend Developer", start: "2022-06", bullets: ["Managed a 500 person organisation worldwide"] } }, // uydurma madde
        { kind: "skill", data: { category: "Skills", items: ["TypeScript", "Rust", "Python"] } }, // Rust atılır
        { kind: "skill", data: { category: "", items: ["Haskell"] } }, // hepsi uydurma
        { kind: "language", data: { name: "English", level: "B2" } },
        { kind: "language", data: { name: "Klingon", level: "" } },
        { kind: "bogus", data: {} },
        { kind: "link", data: { label: "GitHub", url: "https://github.com/x" } }, // label kaynakta yok
      ],
    },
    SRC,
  );
  assert.deepEqual(out.map((d) => d.kind), ["experience", "skill", "language"]);
  assert.deepEqual(out[1].data.items, ["TypeScript", "Python"]);
  assert.equal(out[0].data.start, "2022-06");
});

test("doğrulama: geçersiz ay boşaltılır, şemaya uymayan atılır, çöp girdi boş", () => {
  const out = validateAiOutput({ items: [{ kind: "experience", data: { company: "Acme Software", title: "Backend Developer", start: "Jun 2022" } }] }, SRC);
  assert.equal(out.length, 0); // start zorunlu ve geçersiz -> atıldı
  assert.deepEqual(validateAiOutput(null, SRC), []);
  assert.deepEqual(validateAiOutput({ items: "x" }, SRC), []);
});

test("extractWithAi: uç nokta, başlıklar, JSON-mode ve kod bloğu içindeki yanıt", async () => {
  process.env.AI_BASE_URL = "https://ai.example/v1/";
  process.env.AI_API_KEY = "k";
  assert.ok(aiAvailable());
  let seen: { url: string; init: RequestInit } | null = null;
  const content = "```json\n" + JSON.stringify({ items: [{ kind: "language", data: { name: "English", level: "B2" } }] }) + "\n```";
  const f = (async (url: string, init: RequestInit) => {
    seen = { url, init };
    return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
  }) as unknown as typeof fetch;
  const r = await extractWithAi(SRC, f);
  assert.deepEqual(r, [{ kind: "language", data: { name: "English", level: "B2" } }]);
  assert.equal(seen!.url, "https://ai.example/v1/chat/completions");
  assert.equal((seen!.init.headers as Record<string, string>).authorization, "Bearer k");
  const body = JSON.parse(String(seen!.init.body));
  assert.equal(body.model, "auto");
  assert.deepEqual(body.response_format, { type: "json_object" });
});

test("extractWithAi: HTTP hatası, bozuk JSON, ağ hatası, boş sonuç ve ayarsız ortam null verir", async () => {
  assert.equal(aiAvailable(), false);
  assert.equal(await extractWithAi(SRC, (async () => { throw new Error("x"); }) as never), null); // AI_BASE_URL yok
  process.env.AI_BASE_URL = "https://ai.example/v1";
  const mk = (res: () => Response | Promise<Response>) => (async () => res()) as unknown as typeof fetch;
  assert.equal(await extractWithAi(SRC, mk(() => new Response("no", { status: 500 }))), null);
  assert.equal(await extractWithAi(SRC, mk(() => new Response(JSON.stringify({ choices: [{ message: { content: "not json" } }] })))), null);
  assert.equal(await extractWithAi(SRC, mk(() => { throw new Error("ağ"); })), null);
  assert.equal(await extractWithAi(SRC, mk(() => new Response(JSON.stringify({ choices: [{ message: { content: '{"items":[{"kind":"language","data":{"name":"Klingon"}}]}' } }] })))), null);
});
