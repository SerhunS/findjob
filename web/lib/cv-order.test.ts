import assert from "node:assert/strict";
import { test } from "node:test";
import { buildCvDoc, cvBlocks } from "./cv-doc";
import { CV_SECTIONS, moveTo, normalizeSectionOrder, orderItems } from "./cv-order";

const FACTS = [
  { id: "s", kind: "summary", data: { text: "Özet metni" } },
  { id: "e1", kind: "experience", data: { company: "Ilk AS", title: "A", start: "2020-01", end: "2021-01", bullets: [] } },
  { id: "e2", kind: "experience", data: { company: "Ikinci AS", title: "B", start: "2021-02", end: "", bullets: [] } },
  { id: "p1", kind: "project", data: { name: "Proje Bir", tech: [], description: "", bullets: [] } },
  { id: "p2", kind: "project", data: { name: "Proje Iki", tech: [], description: "", bullets: [] } },
];
const heads = (o = {}, f = FACTS) => cvBlocks(buildCvDoc({ name: "Ada", facts: f, field: "all_engineering" }, o)).filter((b) => b.t === "heading").map((b) => b.a);
const names = (o = {}) => cvBlocks(buildCvDoc({ name: "Ada", facts: FACTS, field: "all_engineering" }, o)).filter((b) => b.t === "entry" || b.t === "project").map((b) => b.a);

test("normalizeSectionOrder: varsayılan şablon sırası; bilinmeyen/yinelenen atılır; eksikler sona", () => {
  assert.deepEqual(normalizeSectionOrder(null), [...CV_SECTIONS]);
  assert.deepEqual(normalizeSectionOrder([]), [...CV_SECTIONS]);
  assert.deepEqual(normalizeSectionOrder(["project", "bogus", "project", "link", "contact", "education"]), ["project", "education", "summary", "experience", "skill", "certificate", "language"]);
});

test("buildCvDoc: sectionOrder bölümleri yeniden dizer; verilmezse şablon sırası", () => {
  assert.deepEqual(heads(), ["PROFESSIONAL SUMMARY", "PROFESSIONAL EXPERIENCE", "PROJECTS"]);
  assert.deepEqual(heads({ sectionOrder: ["project", "experience"] }), ["PROJECTS", "PROFESSIONAL EXPERIENCE", "PROFESSIONAL SUMMARY"]);
  assert.deepEqual(heads({ sectionOrder: ["nope"] }), ["PROFESSIONAL SUMMARY", "PROFESSIONAL EXPERIENCE", "PROJECTS"]);
});

test("buildCvDoc: itemOrder bölüm içi sırayı değiştirir; listede olmayanlar mevcut sırayla sona; bilinmeyen kimlik yok sayılır", () => {
  assert.deepEqual(names(), ["Ilk AS", "Ikinci AS", "Proje Bir", "Proje Iki"]);
  assert.deepEqual(names({ itemOrder: ["p2", "e2", "zzz"] }), ["Ikinci AS", "Ilk AS", "Proje Iki", "Proje Bir"]);
  assert.deepEqual(orderItems([{ id: "a" }, { id: "b" }, { id: "c" }], ["c"]).map((x) => x.id), ["c", "a", "b"]);
});

test("itemOrder ve sectionOrder birlikte (ilana özel CV: genel bölüm sırası + kendi kayıt sırası)", () => {
  const o = { sectionOrder: ["project", "experience"], itemOrder: ["p2", "p1", "e2", "e1"] };
  assert.deepEqual(heads(o), ["PROJECTS", "PROFESSIONAL EXPERIENCE", "PROFESSIONAL SUMMARY"]);
  assert.deepEqual(names(o), ["Proje Iki", "Proje Bir", "Ikinci AS", "Ilk AS"]);
});

test("moveTo: yukarı/aşağı/aynı/bilinmeyen", () => {
  assert.deepEqual(moveTo(["a", "b", "c"], "c", "a"), ["c", "a", "b"]);
  assert.deepEqual(moveTo(["a", "b", "c"], "a", "c"), ["b", "c", "a"]);
  assert.deepEqual(moveTo(["a", "b", "c"], "a", "b"), ["b", "a", "c"]);
  assert.deepEqual(moveTo(["a", "b"], "a", "a"), ["a", "b"]);
  assert.deepEqual(moveTo(["a", "b"], "a", "x"), ["a", "b"]);
});
