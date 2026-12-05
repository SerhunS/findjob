import assert from "node:assert/strict";
import { test } from "node:test";
import { ONBOARDING_DONE, pageAllowed, resumePage } from "./steps";

test("kaydedilmiş adımdan devam", () => {
  assert.equal(resumePage(0), "hedef");
  assert.equal(resumePage(1), "tercihler");
  assert.equal(resumePage(2), "gercekler");
  assert.equal(resumePage(ONBOARDING_DONE), null);
});

test("geri dönmek serbest, ileri atlamak değil", () => {
  assert.equal(pageAllowed("hedef", 2), true);
  assert.equal(pageAllowed("gercekler", 1), false);
  assert.equal(pageAllowed("tercihler", 0), false);
  assert.equal(pageAllowed("gercekler", 3), true);
});
