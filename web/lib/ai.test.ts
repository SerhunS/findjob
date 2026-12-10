import { test } from "node:test";
import assert from "node:assert/strict";
import { aiChat, aiProviders } from "./ai";

const KEYS = ["AI_BASE_URL", "AI_API_KEY", "AI_MODEL", "CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_AI_TOKEN", "CLOUDFLARE_AI_MODEL"] as const;
async function withEnv(env: Partial<Record<(typeof KEYS)[number], string>>, fn: () => Promise<void> | void) {
  const old = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
  for (const k of KEYS) delete process.env[k];
  Object.assign(process.env, env);
  try {
    await fn();
  } finally {
    for (const k of KEYS) if (old[k] === undefined) delete process.env[k];
    else process.env[k] = old[k];
  }
}
const ok = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });

test("aiProviders: Groq önce, Cloudflare ikinci; anahtar eksikse Cloudflare yok", () => {
  assert.deepEqual(aiProviders({}), []);
  assert.deepEqual(aiProviders({ CLOUDFLARE_ACCOUNT_ID: "acc" }), []);
  const p = aiProviders({ AI_BASE_URL: "https://g.example/v1/", AI_MODEL: "m", CLOUDFLARE_ACCOUNT_ID: "acc", CLOUDFLARE_AI_TOKEN: "t" });
  assert.deepEqual(p.map((x) => x.name), ["primary", "cloudflare"]);
  assert.equal(p[0].url, "https://g.example/v1/chat/completions");
  assert.equal(p[1].url, "https://api.cloudflare.com/client/v4/accounts/acc/ai/v1/chat/completions");
  assert.equal(p[1].model, "@cf/openai/gpt-oss-120b");
});

test("aiChat: Groq 429 verirse Cloudflare'e geçer", () =>
  withEnv({ AI_BASE_URL: "https://g.example/v1", CLOUDFLARE_ACCOUNT_ID: "acc", CLOUDFLARE_AI_TOKEN: "t" }, async () => {
    const urls: string[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      urls.push(url);
      if (url.startsWith("https://g.example")) return new Response("rate", { status: 429 });
      assert.equal(JSON.parse(String(init.body)).response_format, undefined);
      return ok('```json\n{"a":1}\n```');
    }) as unknown as typeof fetch;
    assert.deepEqual(await aiChat({ system: "s", user: "u", json: true, fetchImpl }), { a: 1 });
    assert.equal(urls.length, 2);
  }));

test("aiChat: 400 hatasında ve bozuk içerikte sonraki sağlayıcıya geçmez", () =>
  withEnv({ AI_BASE_URL: "https://g.example/v1", CLOUDFLARE_ACCOUNT_ID: "acc", CLOUDFLARE_AI_TOKEN: "t" }, async () => {
    let n = 0;
    const bad = (async () => (n++, new Response("bad", { status: 400 }))) as unknown as typeof fetch;
    assert.equal(await aiChat({ system: "s", user: "u", fetchImpl: bad }), null);
    assert.equal(n, 1);
  }));

test("aiChat: yalnız Cloudflare tanımlıysa onu kullanır", () =>
  withEnv({ CLOUDFLARE_ACCOUNT_ID: "acc", CLOUDFLARE_AI_TOKEN: "t" }, async () => {
    const fetchImpl = (async () => ok("merhaba")) as unknown as typeof fetch;
    assert.equal(await aiChat({ system: "s", user: "u", fetchImpl }), "merhaba");
  }));

test("aiChat: hiçbir sağlayıcı yoksa null", () =>
  withEnv({}, async () => {
    assert.equal(await aiChat({ system: "s", user: "u" }), null);
  }));
