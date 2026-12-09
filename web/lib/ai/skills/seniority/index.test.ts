import assert from "node:assert/strict";
import { test } from "node:test";
import { classifyJobs, seniority } from "./index";
import { runSkill } from "../../skill";

const J = { id: "a", title: "Dev", description: "d", companyName: "Acme" };

test("skill: geçerli sonuç, uydurma kimlik elenir, zarf bozuksa null", async () => {
  const raw = { results: [{ id: "a", seniority: "mid", confidence: 0.9, reason: "x" }, { id: "zz", seniority: "mid", confidence: 0.9 }] };
  assert.deepEqual((await classifyJobs([J], { chat: async () => raw }))?.map((r) => r.id), ["a"]);
  assert.equal(await classifyJobs([J], { chat: async () => ({ results: "x" }) }), null);
  assert.equal(await classifyJobs([J], { chat: async () => null }), null);
  assert.deepEqual(await classifyJobs([], { chat: async () => null }), []);
  assert.deepEqual((await runSkill(seniority, [J], { chat: async () => ({ results: [] }) })).output, []);
});
