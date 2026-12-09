import assert from "node:assert/strict";
import { test } from "node:test";
import { FIXTURES } from "./ai/skills/job-analysis/fixtures";
import { contentHash, departmentOf, occupationOf, ruleInputs, rulesAnalysis, DESC_CAP } from "./job-analysis";
import { detectFields } from "./fields";
import { jobCtxFromAnalysis, prepareJob, type ScoreJob } from "./score";
import { createHash } from "node:crypto";

const scoreJob = (f: (typeof FIXTURES)[number]): ScoreJob => ({ id: f.id, title: f.title, description: f.description, fields: detectFields(f.title, f.description), seniority: "mid", remote: null, source: f.source, firstSeenAt: new Date("2026-12-01") });
const NOW = new Date("2026-12-09");

test("jobCtxFromAnalysis: kural kısmı prepareJob ile birebir aynı (saklama gidiş-dönüşünden sonra da)", () => {
  for (const f of FIXTURES) {
    const j = scoreJob(f);
    const stored = JSON.parse(JSON.stringify(rulesAnalysis({ title: f.title, description: f.description, source: f.source }))); // jsonb gidiş-dönüş
    assert.deepEqual(jobCtxFromAnalysis(j, stored, NOW), prepareJob(j, NOW), f.id);
    assert.deepEqual(stored.rules, ruleInputs(j), f.id);
  }
});

test("prepareJob uzun açıklamayı DESC_CAP'te keser (ruleInputs ile aynı)", () => {
  const f = FIXTURES[1];
  const long = `${f.description}\n${"- doldurma satırı\n".repeat(1000)}Aranan Nitelikler\n- Kubernetes deneyimi\n`;
  assert.ok(long.length > DESC_CAP);
  const j = { ...scoreJob(f), description: long };
  assert.deepEqual(prepareJob(j, NOW).required, ruleInputs(j).required);
});

test("contentHash: başlık ya da açıklama değişince değişir; yalnız ilk DESC_CAP karakter sayılır", () => {
  const a = contentHash("T", "açıklama");
  assert.equal(a, createHash("md5").update("T\naçıklama").digest("hex"));
  assert.notEqual(a, contentHash("T2", "açıklama"));
  assert.notEqual(a, contentHash("T", "açıklama!"));
  assert.equal(contentHash("T", "x".repeat(DESC_CAP) + "a"), contentHash("T", "x".repeat(DESC_CAP) + "b"));
  assert.equal(contentHash("T", null), contentHash("T", ""));
  // Emoji (2 kod birimi) PG left() ile aynı kesilir: kod noktası sayılır.
  const e = "😀".repeat(DESC_CAP + 5);
  assert.equal(contentHash("T", e), createHash("md5").update(`T\n${"😀".repeat(DESC_CAP)}`).digest("hex"));
});

test("departmentOf ve occupationOf", () => {
  assert.equal(departmentOf("Gıda Mühendisliği bölümünden mezun olmak"), "Gıda Mühendisliği");
  assert.equal(departmentOf("Bachelor's degree in Computer Science or a related field"), "Computer Science");
  assert.equal(departmentOf("Electrical and Electronics Engineering degree"), "Electrical and Electronics Engineering");
  assert.equal(departmentOf("bilgisayar mühendisliği mezunu"), "bilgisayar mühendisliği");
  assert.equal(departmentOf("Üniversite mezunu"), undefined);
  assert.equal(occupationOf("DevOps Engineer - Istanbul (Hybrid)"), "DevOps Engineer");
  assert.equal(occupationOf("Yazılım Uzmanı [Remote]"), "Yazılım Uzmanı");
});

test("kural analizi: boş/başlıksız ilanda çökmez, kısa ilanda şart yok", () => {
  const a = rulesAnalysis({ title: "Yazılım Geliştirici", description: null, source: "manual" });
  assert.deepEqual(a.requirements, []);
  assert.equal(a.isSoftware, true);
  assert.equal(a.rules.reqYears, null);
});
