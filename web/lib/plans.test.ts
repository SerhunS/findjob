import assert from "node:assert/strict";
import { test } from "node:test";
import { AI_DAILY_LIMIT } from "./ai-quota";
import { FREE_PLAN, PAID_PLANS, perMonth, priceOf, PRO_FEATURES, savingsPercent } from "./plans";

test("fiyatlar", () => {
  assert.equal(FREE_PLAN.price, 0);
  assert.deepEqual([PAID_PLANS.individual.monthly, PAID_PLANS.individual.quarterly], [149, 379]);
  assert.deepEqual([PAID_PLANS.student.monthly, PAID_PLANS.student.quarterly], [75, 180]);
  assert.equal(priceOf(PAID_PLANS.student, "quarterly"), 180);
  assert.equal(priceOf(PAID_PLANS.individual, "monthly"), 149);
});

test("tasarruf hesaplanır: %15 ve %20", () => {
  assert.equal(savingsPercent(PAID_PLANS.individual), 15);
  assert.equal(savingsPercent(PAID_PLANS.student), 20);
});

test("aylık karşılık", () => {
  assert.equal(perMonth(PAID_PLANS.individual), 126);
  assert.equal(perMonth(PAID_PLANS.student), 60);
});

test("yalnız öğrenci planı doğrulama ister; Pro özellikleri ortak", () => {
  assert.equal(PAID_PLANS.student.needsStudent, true);
  assert.equal(PAID_PLANS.individual.needsStudent, false);
  assert.equal(PRO_FEATURES.length, 5);
});

test("ücretsiz plan AI işlem sayısı ai-quota sabitinden gelir", () => {
  assert.ok(FREE_PLAN.features.includes(`Günde ${AI_DAILY_LIMIT} AI işlemi`));
});
