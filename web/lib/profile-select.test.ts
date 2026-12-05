import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanTags, toggleField, toggleSeniority } from "./profile-select";
import { validateSearchProfile } from "./taxonomy";

test("alan seçimi: en fazla 5", () => {
  let f: string[] = [];
  for (const id of ["backend", "frontend", "mobile", "qa", "data", "game"]) f = toggleField(f, ["junior"], id);
  assert.deepEqual(f, ["backend", "frontend", "mobile", "qa", "data"]);
  assert.deepEqual(toggleField(f, ["junior"], "qa"), ["backend", "frontend", "mobile", "data"]);
});

test("Tüm mühendislik: stajyersiz seçilemez, seçilince diğerlerini siler", () => {
  assert.deepEqual(toggleField(["backend"], ["junior"], "all_engineering"), ["backend"]);
  assert.deepEqual(toggleField(["backend", "qa"], ["intern"], "all_engineering"), ["all_engineering"]);
  assert.deepEqual(toggleField(["all_engineering"], ["intern"], "all_engineering"), []);
  assert.deepEqual(toggleField(["all_engineering"], ["intern"], "qa"), ["qa"]);
});

test("Stajyer kalkınca Tüm mühendislik temizlenir", () => {
  assert.deepEqual(toggleSeniority(["intern", "junior"], ["all_engineering"], "intern"), { seniority: ["junior"], fields: [] });
  assert.deepEqual(toggleSeniority(["intern"], ["all_engineering"], "junior"), { seniority: ["intern", "junior"], fields: ["all_engineering"] });
  assert.deepEqual(toggleSeniority(["senior"], ["qa"], "intern"), { seniority: ["intern", "senior"], fields: ["qa"] });
});

test("arayüz mantığı sunucu doğrulamasıyla uyumlu", () => {
  const s = toggleSeniority([], [], "intern");
  const f = toggleField([], s.seniority, "all_engineering");
  assert.deepEqual(validateSearchProfile({ seniority: s.seniority, fields: f }), []);
});

test("etiket temizliği", () => {
  assert.deepEqual(cleanTags(["  İstanbul ", "istanbul", "", "Dünya   geneli"]), ["İstanbul", "Dünya geneli"]);
  assert.equal(cleanTags(Array.from({ length: 40 }, (_, i) => `x${i}`)).length, 20);
  assert.equal(cleanTags(["a".repeat(100)])[0].length, 60);
});
