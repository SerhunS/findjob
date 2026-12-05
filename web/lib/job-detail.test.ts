import assert from "node:assert/strict";
import { test } from "node:test";
import { fromDescription } from "./job-detail";

test("açıklama gelince seviye ve alan yeniden hesaplanır", () => {
  const r = fromDescription("Yazılım Geliştirici", "3-5 yıl deneyim. React ve TypeScript bilgisi. React hooks, TypeScript.");
  assert.equal(r.seniority, "mid");
  assert.ok(r.fields.includes("frontend"));
  assert.equal(r.keep, true);
});

test("boş açıklama '' olarak saklanır (tekrar çekilmez); teknik olmayan unvan elenir", () => {
  assert.equal(fromDescription("Backend Developer", null).description, "");
  assert.equal(fromDescription("Satış Uzmanı, Yapay Zeka", "x").keep, false);
});
