import assert from "node:assert/strict";
import { test } from "node:test";
import { cvExtractSkill, extractWithAi, VERSION } from "./index";
import { runSkill } from "../../skill";

const SRC = "Acme Software - Backend Developer\nSkills: TypeScript, Python";

test("skill tanımı: ad/sürüm, uydurma elenir, boş sonuç null", async () => {
  assert.equal(cvExtractSkill.name, "cv-extract");
  assert.equal(VERSION, cvExtractSkill.version);
  const ok = { items: [{ kind: "skill", data: { category: "", items: ["TypeScript", "Rust"] } }] };
  const r = await runSkill(cvExtractSkill, SRC, { chat: async () => ok });
  assert.equal(r.source, "ai");
  assert.deepEqual(r.output?.[0].data.items, ["TypeScript"]);
  const bad = await runSkill(cvExtractSkill, SRC, { chat: async () => ({ items: [{ kind: "skill", data: { items: ["Haskell"] } }] }) });
  assert.deepEqual([bad.output, bad.source], [null, "fallback"]);
  assert.equal((await runSkill(cvExtractSkill, SRC, { chat: async () => ({ foo: 1 }) })).output, null);
});
test("extractWithAi: AI kapalıyken null", async () => {
  delete process.env.AI_BASE_URL;
  assert.equal(await extractWithAi(SRC), null);
});
