import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanTags, toggleField, toggleSeniority } from "./profile-select";
import { validateSearchProfile } from "./taxonomy";

test("alan seçimi: en fazla 5", () => {
  let f: string[] = [];
  for (const id of ["backend", "frontend", "mobile", "qa", "data", "game"]) f = toggleField(f, id);
  assert.deepEqual(f, ["backend", "frontend", "mobile", "qa", "data"]);
  assert.deepEqual(toggleField(f, "qa"), ["backend", "frontend", "mobile", "data"]);
});

test("Tüm mühendislik: her seviyede seçilir, seçilince diğerlerini siler", () => {
  assert.deepEqual(toggleField(["backend"], "all_engineering"), ["all_engineering"]);
  assert.deepEqual(toggleField(["backend", "qa"], "all_engineering"), ["all_engineering"]);
  assert.deepEqual(toggleField(["all_engineering"], "all_engineering"), []);
  assert.deepEqual(toggleField(["all_engineering"], "qa"), ["qa"]);
});

test("Seviye değişince alanlar korunur", () => {
  assert.deepEqual(toggleSeniority(["intern", "junior"], ["all_engineering"], "intern"), { seniority: ["junior"], fields: ["all_engineering"] });
  assert.deepEqual(toggleSeniority(["senior"], ["qa"], "intern"), { seniority: ["intern", "senior"], fields: ["qa"] });
});

test("arayüz mantığı sunucu doğrulamasıyla uyumlu", () => {
  const s = toggleSeniority([], [], "intern");
  const f = toggleField([], "all_engineering");
  assert.deepEqual(validateSearchProfile({ seniority: s.seniority, fields: f }), []);
});

test("etiket temizliği", () => {
  assert.deepEqual(cleanTags(["  İstanbul ", "istanbul", "", "Dünya   geneli"]), ["İstanbul", "Dünya geneli"]);
  assert.equal(cleanTags(Array.from({ length: 40 }, (_, i) => `x${i}`)).length, 20);
  assert.equal(cleanTags(["a".repeat(100)])[0].length, 60);
});
