import assert from "node:assert/strict";
import { test } from "node:test";
import { allFieldsLabel, expandFields, FIELD_IDS, FIELDS, PROFESSIONS, professionOf, professionOfField, SENIORITY, validateSearchProfile } from "./taxonomy";

test("liste sırası ve etiketleri", () => {
  assert.deepEqual(SENIORITY.map((s) => s.id), ["intern", "new_grad", "junior", "mid", "senior"]);
  assert.equal(FIELDS.length, 12);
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
  for (const sen of ["intern", "junior", "senior"]) assert.deepEqual(validateSearchProfile({ seniority: [sen], fields: ["all_engineering"] }), []);
  assert.equal(validateSearchProfile({ seniority: ["intern"], fields: ["all_engineering", "backend"] }).length, 1);
});

test("meslekler: her alan tam bir mesleğe ait; varsayılan meslek yazılım/BT 12 alan", () => {
  for (const f of FIELD_IDS) assert.equal(PROFESSIONS.filter((p) => (p.fields as readonly string[]).includes(f)).length, 1, f);
  assert.equal(professionOfField("embedded")?.id, "computer_software");
  assert.equal(professionOfField("food"), undefined);
  assert.deepEqual([...professionOf("computer_software").fields], [...FIELD_IDS]);
  assert.equal(professionOf(null).id, "computer_software"); // bilinmeyen/boş: varsayılan
  assert.equal(professionOf("bilinmeyen").id, "computer_software");
  assert.equal(allFieldsLabel("computer_software"), "Tüm alanlar (Bilgisayar ve Yazılım Mühendisliği)");
});

test("expandFields: all_engineering mesleğin tüm alanlarına açılır; somut alanlar olduğu gibi; bilinmeyen alan atılır", () => {
  assert.deepEqual(expandFields({ fields: ["all_engineering"], profession: "computer_software" }), [...FIELD_IDS]);
  assert.deepEqual(expandFields({ fields: ["all_engineering"] }), [...FIELD_IDS]); // meslek yoksa varsayılan
  assert.deepEqual(expandFields({ fields: ["backend", "qa"], profession: "computer_software" }), ["backend", "qa"]);
  assert.deepEqual(expandFields({ fields: ["backend", "cooking"] }), ["backend"]);
  assert.deepEqual(expandFields({ fields: [] }), []);
});

test("meslek doğrulaması", () => {
  assert.deepEqual(validateSearchProfile({ seniority: ["junior"], fields: ["all_engineering"], profession: "computer_software" }), []);
  assert.equal(validateSearchProfile({ seniority: ["junior"], fields: ["backend"], profession: "gida" }).length, 1);
});
