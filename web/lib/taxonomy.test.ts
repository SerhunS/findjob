import assert from "node:assert/strict";
import { test } from "node:test";
import { canUseAllEngineering, FIELDS, SENIORITY, validateSearchProfile } from "./taxonomy";

test("liste sırası ve etiketleri", () => {
  assert.deepEqual(SENIORITY.map((s) => s.id), ["intern", "new_grad", "junior", "mid", "senior"]);
  assert.equal(FIELDS.length, 12);
});

test("all_engineering yalnızca staj ile", () => {
  assert.equal(canUseAllEngineering(["intern"]), true);
  assert.equal(canUseAllEngineering(["intern", "junior"]), true);
  assert.equal(canUseAllEngineering(["junior"]), false);
});

test("geçerli profiller", () => {
  assert.deepEqual(validateSearchProfile({ seniority: ["junior"], fields: ["backend", "qa"] }), []);
  assert.deepEqual(validateSearchProfile({ seniority: ["intern", "new_grad"], fields: ["all_engineering"] }), []);
  assert.deepEqual(validateSearchProfile({ seniority: ["mid"], fields: FIELDS.slice(0, 5).map((f) => f.id) }), []);
});

test("geçersiz profiller", () => {
  assert.equal(validateSearchProfile({ seniority: [], fields: ["backend"] }).length, 1);
  assert.equal(validateSearchProfile({ seniority: ["guru"], fields: ["backend"] }).length, 1);
  assert.equal(validateSearchProfile({ seniority: ["junior"], fields: [] }).length, 1);
  assert.equal(validateSearchProfile({ seniority: ["junior"], fields: FIELDS.slice(0, 6).map((f) => f.id) }).length, 1);
  assert.equal(validateSearchProfile({ seniority: ["junior"], fields: ["cooking"] }).length, 1);
});

test("all_engineering kuralları", () => {
  assert.equal(validateSearchProfile({ seniority: ["junior"], fields: ["all_engineering"] }).length, 1);
  assert.equal(validateSearchProfile({ seniority: ["intern"], fields: ["all_engineering", "backend"] }).length, 1);
});
