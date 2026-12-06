// Değerlendirme: sentetik profil × ilan etiketleri (lib/fixtures/match-eval.json) üzerinde sıralama kalitesi.
// v1 = eski puanlayıcı (donmuş kopya), v2 = bu sürüm. Ölçüt: precision@10 (profil başına, ilanlar puana göre sıralı), profil ortalaması.
import assert from "node:assert/strict";
import { test } from "node:test";
import fixture from "./fixtures/match-eval.json";
import { scoreJob as scoreV1, skillTerms } from "./fixtures/score-v1";
import { detectFields } from "./fields";
import { buildProfileCtx, scoreJobs, type FactRow } from "./score";
import { detectSeniority } from "./seniority";

type FJob = (typeof fixture.jobs)[number];
const NOW = new Date(fixture.now);
const ids = fixture.jobs.map((j) => j.id);
const K = 10;

const byScore = (scores: Map<string, number>, order: string[] = ids) =>
  [...order].sort((a, b) => scores.get(b)! - scores.get(a)! || fixture.jobs.find((j) => j.id === a)!.ageDays - fixture.jobs.find((j) => j.id === b)!.ageDays);

const pAtK = (ranked: string[], relevant: Set<string>, k = K) => ranked.slice(0, k).filter((id) => relevant.has(id)).length / k;

function rankV1(p: (typeof fixture.profiles)[number]) {
  const sp = { ...p.input, skills: skillTerms(p.facts as FactRow[]) };
  const s = new Map(fixture.jobs.map((j: FJob) => [j.id, scoreV1(sp, { title: j.title, description: j.description, fields: detectFields(j.title, j.description), seniority: detectSeniority(j.title, j.description), remote: j.remote }).score]));
  return byScore(s);
}

function scoresV2(p: (typeof fixture.profiles)[number]) {
  const ctx = buildProfileCtx(p.input, p.facts as FactRow[], undefined, NOW);
  const jobs = fixture.jobs.map((j: FJob) => {
    const when = new Date(NOW.getTime() - j.ageDays * 86_400_000);
    return { id: j.id, title: j.title, description: j.description, fields: detectFields(j.title, j.description), seniority: detectSeniority(j.title, j.description), remote: j.remote, firstSeenAt: when, source: j.source, verified: j.verified };
  });
  const rs = scoreJobs(ctx, jobs, NOW);
  return new Map(jobs.map((j, i) => [j.id, rs[i] ? rs[i]!.total0to100 : -1]));
}

const rel = (p: (typeof fixture.profiles)[number]) => new Set(p.relevant);

test("eval: ≥40 etiketli profil×ilan çifti, çeşitli alan/dil/seviye", () => {
  const pairs = fixture.profiles.length * fixture.jobs.length;
  assert.ok(pairs >= 40, String(pairs));
  const levels = new Set(fixture.jobs.map((j) => detectSeniority(j.title, j.description)));
  for (const l of ["intern", "junior", "mid", "senior"]) assert.ok(levels.has(l as never), `seviye ${l} yok`);
  const fields = new Set(fixture.jobs.flatMap((j) => detectFields(j.title, j.description)));
  for (const f of ["backend", "network", "devops", "data", "qa", "embedded", "frontend"]) assert.ok(fields.has(f as never), `alan ${f} yok`);
  assert.ok(fixture.jobs.some((j) => /Aranan Nitelikler/.test(j.description)) && fixture.jobs.some((j) => /Requirements/.test(j.description)));
});

test("eval: etiketli ilanların hiçbiri kesin elemeyle (null) düşmez", () => {
  for (const p of fixture.profiles) {
    const s = scoresV2(p);
    for (const id of p.relevant) assert.ok(s.get(id)! >= 0, `${p.id}: ${id} elendi`);
  }
});

test("eval: precision@10 v2 >= v1 (sayılar rapor edilir)", () => {
  let v1 = 0;
  let v2 = 0;
  const rows: string[] = [];
  for (const p of fixture.profiles) {
    const a = pAtK(rankV1(p), rel(p));
    const b = pAtK(byScore(scoresV2(p)), rel(p));
    v1 += a;
    v2 += b;
    rows.push(`${p.id}: v1 ${a.toFixed(2)} v2 ${b.toFixed(2)}`);
  }
  const n = fixture.profiles.length;
  console.log(`# precision@${K} ortalama (${n} profil, ${fixture.jobs.length} ilan): v1 ${(v1 / n).toFixed(3)} -> v2 ${(v2 / n).toFixed(3)}\n# ${rows.join("\n# ")}`);
  assert.ok(v2 >= v1, `v2 ${v2 / n} < v1 ${v1 / n}`);
});

test("eval: precision@3 ve @5 (yalnız bilgi: sayılar yazdırılır)", () => {
  for (const k of [3, 5]) {
    let v1 = 0;
    let v2 = 0;
    for (const p of fixture.profiles) {
      v1 += pAtK(rankV1(p), rel(p), k);
      v2 += pAtK(byScore(scoresV2(p)), rel(p), k);
    }
    const n = fixture.profiles.length;
    console.log(`# precision@${k} ortalama: v1 ${(v1 / n).toFixed(3)} -> v2 ${(v2 / n).toFixed(3)}`);
    assert.ok(v1 >= 0 && v2 >= 0);
  }
});

test("eval: R-precision (ilk R sonuçta etiketli oranı, R = etiketli sayısı) v2 >= v1", () => {
  let v1 = 0;
  let v2 = 0;
  for (const p of fixture.profiles) {
    v1 += pAtK(rankV1(p), rel(p), p.relevant.length) ;
    v2 += pAtK(byScore(scoresV2(p)), rel(p), p.relevant.length);
  }
  const n = fixture.profiles.length;
  console.log(`# R-precision ortalama: v1 ${(v1 / n).toFixed(3)} -> v2 ${(v2 / n).toFixed(3)}`);
  assert.ok(v2 >= v1);
});
