import assert from "node:assert/strict";
import { test } from "node:test";
import { computeHealth, isCorrect, overall, perSourceRuns, sampleKinds, statusOf, type HealthData, type Section } from "./health";

const NOW = new Date("2026-12-06T10:00:00Z");
const base = (): HealthData => ({
  jobs: {
    open: 100,
    bySource: [{ source: "lever:acme", total: 100, unknownSeniority: 5, noDescription: 2, noLocation: 1, remote: 10, remoteTrUnknown: 1, stale: 1 }],
    bySenioritySource: [],
    duplicateClusters: 0,
    unique: 0,
    companiesTotal: 20,
    companiesNoDisplayName: 0,
    runs: [],
  },
  accuracy: { eval: { precision: 0.97, recall: 0.99, ads: 20, generatedAt: "2026-12-01T00:00:00Z" }, rows: [] },
  users: { count: 5, limit: 20, noFacts: 0, noSkills: 0, noCv: 0, docs7d: 1, aiToday: 0, studentsTotal: 0, studentsVerified: 0 },
  infra: { commit: null, dbBytes: 1, rows: { job: 100, jobClosed: 0, company: 20, user: 5, document: 0, collectRun: 1 }, cron: { at: NOW, seconds: 100 }, lastRunAt: new Date(NOW.getTime() - 3_600_000), apiErrors: [] },
  now: NOW,
});

test("statusOf: yüksek kötü ve düşük kötü eşikleri, sınır değerleri", () => {
  assert.equal(statusOf("unknownSeniorityPct", 19.9), "ok");
  assert.equal(statusOf("unknownSeniorityPct", 20), "warn");
  assert.equal(statusOf("unknownSeniorityPct", 40), "bad");
  assert.equal(statusOf("precision", 0.9), "ok");
  assert.equal(statusOf("precision", 0.85), "warn");
  assert.equal(statusOf("precision", 0.79), "bad");
  assert.equal(statusOf("cronSeconds", 240), "warn");
  assert.equal(statusOf("cronSeconds", 239), "ok");
  assert.equal(statusOf("recall", null), null);
});

test("sağlıklı veri: genel skor yüksek, yapılacak yok", () => {
  const h = computeHealth(base());
  assert.equal(h.status, "ok");
  assert.ok(h.score! >= 80);
  assert.equal(h.todos.length, 0);
});

test("belirsiz seviye yüksekse yapılacak kaynağı ve oranı söyler, skor düşer", () => {
  const d = base();
  d.jobs.bySource = [
    { source: "lever:acme", total: 100, unknownSeniority: 55, noDescription: 0, noLocation: 0, remote: 0, remoteTrUnknown: 0, stale: 0 },
    { source: "remotive", total: 100, unknownSeniority: 5, noDescription: 0, noLocation: 0, remote: 0, remoteTrUnknown: 0, stale: 0 },
  ];
  d.jobs.open = 200;
  const h = computeHealth(d); // genel oran %30 -> Dikkat
  const t = h.todos.find((x) => x.text.includes("belirsiz"))!;
  assert.equal(t.status, "warn");
  assert.match(t.text, /^Lever ilanlarının %55'inin seviyesi belirsiz — yapay zekâ adımı bu gece çalışacak\.$/);
  assert.ok(h.score! < computeHealth(base()).score!);
});

test("yapılacaklar: Sorun önce gelir; cron 240 sn üstü uyarı, API hatası listelenir, eval yoksa uyarı", () => {
  const d = base();
  d.infra.cron = { at: NOW, seconds: 250 };
  d.infra.apiErrors = [{ source: "jsearch", error: "429 kota doldu" }];
  d.jobs.bySource[0].noDescription = 50; // %50 -> Sorun
  d.accuracy.eval = null;
  const h = computeHealth(d);
  assert.equal(h.todos[0].status, "bad");
  assert.ok(h.todos.some((t) => t.text.includes("Cron 250 sn")));
  assert.ok(h.todos.some((t) => t.text.includes("jsearch") && t.text.includes("429 kota doldu")));
  assert.ok(h.todos.some((t) => t.text.includes("eval-summary.json")));
});

test("etiket doğruluğu: 5'ten az etiketle hesaplanmaz; yeterliyse düşük doğruluk Sorun", () => {
  const d = base();
  d.accuracy.rows = [{ kind: "seniority:title", labeled: 4, correct: 0 }];
  assert.equal(computeHealth(d).sections[1].metrics.find((m) => m.key === "sacc")!.status, null);
  d.accuracy.rows = [{ kind: "seniority:title", labeled: 10, correct: 5 }, { kind: "seniority:ai", labeled: 10, correct: 5 }];
  const m = computeHealth(d).sections[1].metrics.find((x) => x.key === "sacc")!;
  assert.equal(m.value, 0.5);
  assert.equal(m.status, "bad");
});

test("overall: ağırlıklı ortalama, verisi olmayan bölüm dışarıda; hiç veri yoksa null", () => {
  const sec = (id: Section["id"], score: number | null): Section => ({ id, title: id, explain: "", status: null, score, metrics: [] });
  assert.deepEqual(overall([sec("ilan", 100), sec("dogruluk", null), sec("kullanici", null), sec("altyapi", null)]), { score: 100, status: "ok" });
  assert.equal(overall([sec("ilan", 20), sec("altyapi", 100)]).score, Math.round((20 * 40 + 100 * 20) / 60));
  assert.deepEqual(overall([sec("ilan", null)]), { score: null, status: null });
});

test("isCorrect: konum kodları küme olarak, seviye birebir", () => {
  assert.ok(isCorrect("location", "TR-35, DE", "de,tr-35"));
  assert.ok(!isCorrect("location", "TR-35", "TR-34"));
  assert.ok(isCorrect("seniority", "mid", "mid"));
  assert.ok(!isCorrect("seniority", "mid", "senior"));
});

test("perSourceRuns: son başarı ve son hata ayrı izlenir (yeniden eskiye)", () => {
  const t = (h: number) => new Date(NOW.getTime() - h * 3_600_000);
  const r = perSourceRuns([
    { startedAt: t(1), sources: [{ name: "a", error: "patladı" }] },
    { startedAt: t(25), sources: [{ name: "a" }] },
    { startedAt: t(49), sources: [{ name: "a", error: "eski hata" }] },
  ]);
  assert.equal(r[0].lastError, "patladı");
  assert.equal(r[0].lastErrorAt?.getTime(), t(1).getTime());
  assert.equal(r[0].lastSuccessAt?.getTime(), t(25).getTime());
});

test("sampleKinds: konum sonda, etiketli türler dahil", () => {
  assert.deepEqual(sampleKinds(["title", "ai"], [{ kind: "seniority:user", labeled: 1, correct: 1 }]), ["seniority:ai", "seniority:title", "seniority:user", "location"]);
});
