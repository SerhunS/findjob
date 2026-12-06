import assert from "node:assert/strict";
import { test } from "node:test";
import { clusterId, normalizeTitle } from "./job-cluster";

const titles: [string, string | null, string][] = [
  ["Senior Backend Engineer", null, "backend engineer"],
  ["Backend Engineer (m/f/d)", null, "backend engineer"],
  ["Backend Engineer [Remote]", null, "backend engineer"],
  ["Backend Engineer - Istanbul", null, "backend engineer"],
  ["Backend Engineer | Remote", null, "backend engineer"],
  ["Backend Engineer @ Acme", null, "backend engineer"],
  ["Junior Backend Engineer", null, "backend engineer"],
  ["Yazılım Geliştirme Uzmanı İstanbul", "İstanbul", "yazilim gelistirme uzmani"],
  ["Yazılım Mühendisi Stajyer", null, "yazilim muhendisi"],
  ["Yeni Mezun QA Engineer", null, "qa engineer"],
  ["C++ Developer", null, "c++ developer"],
  [".NET Developer", null, ".net developer"],
];
for (const [t, loc, want] of titles) test(`normalizeTitle(${JSON.stringify(t)})`, () => assert.equal(normalizeTitle(t, loc), want));

const J = (companyName: string | null, title: string, country: string | null = "TR", location: string | null = null) => ({ companyName, title, country, location });

test("aynı firma + başlık (farklı yazım, seviye, konum, hukuki ek) aynı kümede", () => {
  const a = clusterId(J("TEMSER ÇELİK SAN. VE TİC. LTD. ŞTİ.", "Backend Developer - İstanbul"));
  assert.ok(a);
  assert.equal(a, clusterId(J("Temser Çelik", "Senior Backend Developer (m/f/d)")));
});
test("farklı firma, başlık ya da ülke ayrı küme", () => {
  const a = clusterId(J("Acme", "Backend Developer"));
  assert.notEqual(a, clusterId(J("Beta", "Backend Developer")));
  assert.notEqual(a, clusterId(J("Acme", "Frontend Developer")));
  assert.notEqual(a, clusterId(J("Acme", "Backend Developer", "DE")));
});
test("firma yok ya da gizli firma ise küme yok", () => {
  assert.equal(clusterId(J(null, "Backend Developer")), null);
  assert.equal(clusterId(J("Gizli Firma", "Backend Developer")), null);
  assert.equal(clusterId(J("Acme", "(Remote)")), null);
});
