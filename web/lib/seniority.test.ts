import assert from "node:assert/strict";
import { test } from "node:test";
import { detectSeniority, isEngineeringInternship, matchesSeniority } from "./seniority";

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
