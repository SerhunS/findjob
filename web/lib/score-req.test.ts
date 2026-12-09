import assert from "node:assert/strict";
import { test } from "node:test";
import type { Requirement } from "./job-analysis";
import { coverage, departmentMatch, evalRequirement, evalRequirements, mentions, type ReqProfile } from "./score-req";
import { findSkills } from "./skills";

const [PY] = findSkills("Python");
const [DOCKER] = findSkills("Docker");
const profile = (o: Partial<ReqProfile> = {}): ReqProfile => ({ skills: new Set([PY]), userYears: 2, yearsEstimated: false, eduLevel: 2, degrees: ["Bilgisayar Mühendisliği"], langs: new Set(["tr", "en"]), remoteOk: true, factsText: "kubernetes ile iso 9001 denetimi; izmir", ...o });
const req = (o: Partial<Requirement> & Pick<Requirement, "kind" | "text">): Requirement => ({ quote: "ilan metni", must: true, ...o });

test("skill: skillIds kesişimi ok, yoksa missing; skillIds yoksa metin eşleşmesi, o da yoksa missing", () => {
  assert.equal(evalRequirement(profile(), req({ kind: "skill", text: "Python", skillIds: [PY] })).status, "ok");
  const miss = evalRequirement(profile(), req({ kind: "skill", text: "Docker", skillIds: [DOCKER] }));
  assert.equal(miss.status, "missing");
  assert.match(miss.reason, /Docker yok/);
  assert.equal(evalRequirement(profile(), req({ kind: "skill", text: "Kubernetes" })).status, "ok"); // büyük/küçük harf duyarsız metin eşleşmesi
  assert.equal(evalRequirement(profile(), req({ kind: "skill", text: "Terraform" })).status, "missing");
});

test("experience: yıl karşılaştırması; tahmini yıl belirtilir; yıl yoksa unknown", () => {
  assert.equal(evalRequirement(profile(), req({ kind: "experience", text: "2+ yıl", years: 2 })).status, "ok");
  const m = evalRequirement(profile({ userYears: 1, yearsEstimated: true }), req({ kind: "experience", text: "3+ yıl", years: 3 }));
  assert.equal(m.status, "missing");
  assert.match(m.reason, /en az 3 yıl.*sende 1 yıl var \(seviyenden tahmin\)/);
  assert.equal(evalRequirement(profile(), req({ kind: "experience", text: "deneyim" })).status, "unknown");
  assert.equal(evalRequirements(profile(), [req({ kind: "experience", text: "0 yıl", years: 0 })]).length, 0); // "deneyim aranmıyor" istek sayılmaz
});

test("education: düzey ve bölüm; Gıda ilanı yazılım profilinde ✗ (bölüm nedeniyle), yakın bölüm ok + not", () => {
  const gida = evalRequirement(profile(), req({ kind: "education", text: "Gıda Mühendisliği mezunu", level: "lisans", department: "Gıda Mühendisliği" }));
  assert.equal(gida.status, "missing");
  assert.equal(gida.reason, "İlan Gıda Mühendisliği mezunu istiyor; sen Bilgisayar Mühendisliği.");
  const near = evalRequirement(profile({ degrees: ["Yazılım Mühendisliği"] }), req({ kind: "education", text: "Bilgisayar Mühendisliği mezunu", level: "lisans", department: "Bilgisayar Mühendisliği" }));
  assert.equal(near.status, "ok");
  assert.match(near.reason, /yakın alan/);
  assert.equal(evalRequirement(profile({ degrees: ["Elektrik-Elektronik Mühendisliği"] }), req({ kind: "education", text: "x", level: "lisans", department: "Bilgisayar Mühendisliği" })).status, "ok");
  const lvl = evalRequirement(profile({ eduLevel: 2 }), req({ kind: "education", text: "Yüksek lisans", level: "yuksek_lisans" }));
  assert.equal(lvl.status, "missing");
  assert.match(lvl.reason, /Yüksek lisans istiyor; sende Lisans var/);
  assert.equal(evalRequirement(profile(), req({ kind: "education", text: "Lisans mezunu", level: "lisans" })).status, "ok");
  assert.equal(evalRequirement(profile({ eduLevel: null, degrees: [] }), req({ kind: "education", text: "Lisans mezunu", level: "lisans" })).status, "unknown");
});

test("departmentMatch: aynı sözcük same, yazılım/BT grubu near, farklı other, genel ilan bölümü generic, kayıtta bölüm yoksa unknown", () => {
  assert.equal(departmentMatch(["Bilgisayar Mühendisliği, Lisans"], "Bilgisayar Mühendisliği").kind, "same");
  assert.equal(departmentMatch(["Computer Engineering"], "Yazılım Mühendisliği").kind, "near");
  assert.equal(departmentMatch(["Bilişim Sistemleri"], "Elektrik-Elektronik Mühendisliği").kind, "near");
  assert.equal(departmentMatch(["Makine Mühendisliği"], "Bilgisayar Mühendisliği").kind, "other");
  assert.equal(departmentMatch(["Makine Mühendisliği"], "Mühendislik").kind, "generic");
  assert.equal(departmentMatch(["Lisans"], "Gıda Mühendisliği").kind, "unknown");
});

test("language: profildeki dillerle karşılaştırır", () => {
  assert.equal(evalRequirement(profile(), req({ kind: "language", text: "İngilizce", lang: "en" })).status, "ok");
  const de = evalRequirement(profile(), req({ kind: "language", text: "Almanca", lang: "de" }));
  assert.equal(de.status, "missing");
  assert.match(de.reason, /Almanca istiyor; profilinde yok/);
  assert.equal(evalRequirement(profile(), req({ kind: "language", text: "Esperanto", lang: "esperanto" })).status, "unknown");
});

test("work_mode: uzaktan çalışma remoteOk ile; diğer çalışma biçimleri ve sertifika/ehliyet/konum/diğer metin eşleşmesi ya da unknown", () => {
  assert.equal(evalRequirement(profile(), req({ kind: "work_mode", text: "Uzaktan çalışma" })).status, "ok");
  assert.equal(evalRequirement(profile({ remoteOk: false }), req({ kind: "work_mode", text: "Uzaktan çalışma" })).status, "missing");
  const shift = evalRequirement(profile(), req({ kind: "work_mode", text: "Vardiyalı çalışma" }));
  assert.deepEqual([shift.status, shift.reason], ["unknown", "Profilinde bilgi yok."]);
  assert.equal(evalRequirement(profile(), req({ kind: "certificate", text: "ISO 9001" })).status, "ok");
  assert.equal(evalRequirement(profile(), req({ kind: "certificate", text: "HACCP" })).status, "unknown");
  assert.equal(evalRequirement(profile(), req({ kind: "license", text: "B sınıfı ehliyet" })).status, "unknown");
  assert.equal(evalRequirement(profile(), req({ kind: "location", text: "İzmir" })).status, "ok");
  assert.equal(evalRequirement(profile(), req({ kind: "other", text: "Takım çalışması" })).status, "unknown");
});

test("mentions: sözcük sınırı (Go, Django içinde sayılmaz)", () => {
  assert.equal(mentions("django ile api", "Go"), false);
  assert.equal(mentions("go ve rust", "Go"), true);
  assert.equal(mentions("c++ bilgisi", "C++"), true);
});

test("coverage: zorunlu 2×, tercih 1×, bilinmeyen yarım; istek yoksa null", () => {
  assert.equal(coverage([], 2), null);
  assert.equal(coverage([{ must: true, status: "ok" }, { must: false, status: "missing" }], 2), 2 / 3);
  assert.equal(coverage([{ must: true, status: "unknown" }, { must: true, status: "ok" }], 2), 0.75);
  assert.equal(coverage([{ must: false, status: "ok" }, { must: false, status: "ok" }], 3), 1);
});
