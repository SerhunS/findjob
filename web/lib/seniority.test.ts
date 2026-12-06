import assert from "node:assert/strict";
import { test } from "node:test";
import { detectSeniority, fromLevel, isEngineeringInternship, matchesSeniority, parseExperience, resolveSeniority } from "./seniority";

const cases: [string, string | undefined, string][] = [
  ["Software Engineering Intern", undefined, "intern"],
  ["Summer Internship 2027", undefined, "intern"],
  ["Yazılım Stajyeri", undefined, "intern"],
  ["Backend Developer", "We have 10 years of company history. Python, Go.", "unknown"],
  ["Backend Developer", "At least 6 years of professional experience.", "senior"],
  ["Uzun Dönem Stajyer – Backend", undefined, "intern"],
  ["UZUN DÖNEM STAJ PROGRAMI", undefined, "intern"],
  ["New Grad Software Engineer", undefined, "new_grad"],
  ["Graduate Program 2027", undefined, "new_grad"],
  ["Entry-Level Developer", undefined, "new_grad"],
  ["Yeni Mezun Yazılım Geliştirici", undefined, "new_grad"],
  ["Yazılım Geliştirici", "0 yıl deneyim yeterli", "new_grad"],
  ["Junior Backend Developer", undefined, "junior"],
  ["Jr. Frontend Engineer", undefined, "junior"],
  ["Backend Developer", "1-2 years of experience", "junior"],
  ["Senior Java Developer", undefined, "senior"],
  ["Sr. DevOps Engineer", undefined, "senior"],
  ["Tech Lead", undefined, "senior"],
  ["Principal Engineer", undefined, "senior"],
  ["Staff Software Engineer", undefined, "senior"],
  ["KIDEMLİ Yazılım Mühendisi", undefined, "senior"],
  ["Backend Developer", "5+ years experience", "senior"],
  ["Backend Developer", "En az 5 yıl deneyim", "senior"],
  ["Backend Developer", "Minimum 6 years of experience", "senior"],
  ["Mid-level Backend Engineer", undefined, "mid"],
  ["Backend Developer", "3+ years of experience", "mid"],
  ["Yazılım Geliştirici", "2-5 yıl deneyimli", "mid"],
  ["Yazılım Geliştirici", "En az 3 yıllık deneyim", "mid"],
  // yanlış pozitifler
  ["Internal Tools Engineer", undefined, "unknown"],
  ["International Payments Developer", undefined, "unknown"],
  ["Backend Developer", "Stajyer değil, tam zamanlı çalışan arıyoruz", "unknown"],
  ["Junior Backend Developer", "Senior engineers will mentor you", "junior"],
  ["Backend Developer", "senior engineers will mentor you", "unknown"],
  ["Yazılım Uzmanı", undefined, "unknown"],
];
for (const [title, desc, want] of cases) {
  test(`${title} | ${desc ?? "-"} -> ${want}`, () => assert.equal(detectSeniority(title, desc), want));
}

test("matchesSeniority", () => {
  assert.equal(matchesSeniority("unknown", ["senior"]), true);
  assert.equal(matchesSeniority("junior", ["junior", "mid"]), true);
  assert.equal(matchesSeniority("senior", ["junior"]), false);
});

test("isEngineeringInternship", () => {
  assert.equal(isEngineeringInternship("Makine Mühendisliği Stajyeri"), true);
  assert.equal(isEngineeringInternship("Electrical Engineering Intern"), true);
  assert.equal(isEngineeringInternship("Marketing Intern"), false);
  assert.equal(isEngineeringInternship("Senior Engineer"), false);
  assert.equal(isEngineeringInternship("Internal Engineering Lead"), false);
});

const levels: [string, string | null][] = [
  ["Stajyer", "intern"],
  ["Yeni başlayan", "new_grad"],
  ["Yeni Mezun", "new_grad"],
  ["Uzman Yardımcısı", "junior"],
  ["Orta Düzey", "mid"],
  ["Orta Düzey Yönetici", "mid"],
  ["Uzman", "mid"],
  ["Kıdemli Uzman", "senior"],
  ["Yönetici", "senior"],
  ["Müdür", "senior"],
  ["Direktör", "senior"],
  ["Takım Lideri", "senior"],
  ["Eleman", null],
  ["", null],
];
for (const [raw, want] of levels) test(`etiket "${raw}" -> ${want}`, () => assert.equal(fromLevel(raw)?.level ?? null, want));

test("parseExperience", () => {
  assert.deepEqual(parseExperience("En az 3 yıl"), { min: 3, max: null });
  assert.deepEqual(parseExperience("3-5 yıl"), { min: 3, max: 5 });
  assert.deepEqual(parseExperience("3 – 5 Yıl"), { min: 3, max: 5 });
  assert.deepEqual(parseExperience("10+ yıl"), { min: 10, max: null });
  assert.deepEqual(parseExperience("Deneyimsiz"), { min: 0, max: 0 });
  assert.equal(parseExperience("Deneyimli"), null);
});

test("etiket tek başına: kaynak field", () => {
  assert.deepEqual(resolveSeniority("Yazılım Geliştirici", "", { levelRaw: "Uzman Yardımcısı" }), { seniority: "junior", source: "field", confidence: 0.7 });
  assert.equal(resolveSeniority("Yazılım Geliştirici", "", { levelRaw: "Eleman" }).seniority, "unknown");
});

test("çelişki: yıl etiketi yener (Junior + 3-5 yıl -> mid)", () => {
  const r = resolveSeniority("Backend Developer", "3-5 years of experience required", { levelRaw: "Junior" });
  assert.equal(r.seniority, "mid");
  assert.equal(r.source, "years");
  // Orta Düzey etiketi + alandaki deneyim yılı
  assert.equal(resolveSeniority("Yazılım Geliştirici", "", { levelRaw: "Orta Düzey", experienceMin: 1, experienceMax: 2 }).seniority, "junior");
  assert.equal(resolveSeniority("Yazılım Geliştirici", "", { levelRaw: "Uzman Yardımcısı", experienceMin: 6 }).seniority, "senior");
  // alandaki yıl açıklamadaki yıldan önce gelir; Deneyimsiz -> yeni mezun
  assert.equal(resolveSeniority("Yazılım Geliştirici", "5+ years experience", { experienceMin: 0, experienceMax: 0 }).seniority, "new_grad");
});

test("staj etiketi yıla yenilmez; başlıktaki anahtar sözcük etikete yenilmez", () => {
  assert.equal(resolveSeniority("Yazılım Geliştirici", "2 yıl deneyim şart değil", { levelRaw: "Stajyer" }).seniority, "intern");
  const t = resolveSeniority("Senior Backend Developer", "", { levelRaw: "Uzman Yardımcısı" });
  assert.deepEqual([t.seniority, t.source], ["senior", "title"]);
});

test("kaynak ve güven: başlık, yıl, açıklamada yeni mezun, bilinmeyen", () => {
  assert.deepEqual(resolveSeniority("Junior Dev"), { seniority: "junior", source: "title", confidence: 0.9 });
  assert.equal(resolveSeniority("Dev", "5+ years experience").source, "years");
  assert.deepEqual(resolveSeniority("Dev", "we welcome new grads"), { seniority: "new_grad", source: "desc", confidence: 0.6 });
  assert.deepEqual(resolveSeniority("Dev"), { seniority: "unknown", source: null, confidence: 0 });
});

test("resolveSeniority: başlık etiketi yılla çelişirse yıl kazanır (K19)", () => {
  assert.equal(resolveSeniority("Junior Backend Developer", "En az 3-5 yıl deneyim").seniority, "mid");
  assert.equal(resolveSeniority("Senior Engineer", "5+ years of experience").seniority, resolveSeniority("Engineer", "5+ years of experience").seniority);
  assert.equal(resolveSeniority("Stajyer Yazılım", "3 yıl deneyim").seniority, "intern");
});
