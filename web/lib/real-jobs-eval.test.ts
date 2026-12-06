// G1 değerlendirme: 20 gerçek ilan (lib/fixtures/real-jobs-g1.json) üzerinde beceri çıkarımı precision/recall.
// Etiketler label.labeledBy="model-draft" (kullanıcı gözden geçirecek). Çıktı: docs/g1-eslesme-degerlendirme.md (test her çalışınca yeniden üretir).
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { test } from "node:test";
import { prepareJob } from "./score";
import { SKILLS, skillName } from "./skills";

type Label = { required: string[]; preferred: string[]; labeledBy: string };
type Ad = { id: string; title: string; source: string; description: string; label: Label | null };
const ads: Ad[] = JSON.parse(readFileSync(new URL("./fixtures/real-jobs-g1.json", import.meta.url), "utf8"));
const DOC = new URL("../../docs/g1-eslesme-degerlendirme.md", import.meta.url);

const SUMMARY = new URL("./fixtures/eval-summary.json", import.meta.url);
const MIN_PRECISION = 0.9;
const MIN_RECALL = 0.8;

const extract = (a: Ad) => {
  const c = prepareJob({ title: a.title, description: a.description, source: a.source, fields: [], seniority: "unknown", remote: null });
  return { required: c.required.map(skillName), preferred: c.preferred.map(skillName) };
};
const ratio = (n: number, d: number) => (d ? n / d : 1);
const pct = (n: number) => (n * 100).toFixed(0) + "%";

test("gerçek ilanlar: 20 ilan etiketli, etiket adları sözlükte var", () => {
  assert.equal(ads.length, 20);
  const known = new Set(SKILLS.map((t) => t.name));
  for (const a of ads) {
    assert.ok(a.label && a.label.labeledBy === "model-draft", `${a.title}: etiket yok`);
    for (const n of [...a.label.required, ...a.label.preferred]) assert.ok(known.has(n), `${a.title}: sözlükte yok: ${n}`);
    assert.ok(!a.label.required.some((n) => a.label!.preferred.includes(n)), `${a.title}: hem gerekli hem tercih`);
  }
});

test("gerçek ilanlar: gerekli+tercih beceri çıkarımı precision >= 0.90 ve recall >= 0.80 (rapor docs/ altına yazılır)", () => {
  let tp = 0;
  let nExtracted = 0;
  let nExpected = 0;
  let sideOk = 0; // doğru bulunanlardan gerekli/tercih tarafı da doğru olanlar
  const rows: string[] = [];
  for (const a of ads) {
    const want = new Map<string, "G" | "T">([...a.label!.required.map((n) => [n, "G"] as const), ...a.label!.preferred.map((n) => [n, "T"] as const)]);
    const got = extract(a);
    const have = new Map<string, "G" | "T">([...got.required.map((n) => [n, "G"] as const), ...got.preferred.map((n) => [n, "T"] as const)]);
    const hit = [...have.keys()].filter((n) => want.has(n));
    const extra = [...have.keys()].filter((n) => !want.has(n));
    const missing = [...want.keys()].filter((n) => !have.has(n));
    tp += hit.length;
    nExtracted += have.size;
    nExpected += want.size;
    sideOk += hit.filter((n) => want.get(n) === have.get(n)).length;
    const fmt = (m: Map<string, "G" | "T">) => (m.size ? [...m].map(([n, k]) => `${n} (${k})`).join(", ") : "—");
    const note = [extra.length ? `fazla: ${extra.join(", ")}` : "", missing.length ? `eksik: ${missing.join(", ")}` : ""].filter(Boolean).join("; ") || "—";
    rows.push(`| ${a.title} | ${a.source} | ${fmt(want)} | ${fmt(have)} | ${have.size ? pct(ratio(hit.length, have.size)) : "—"} | ${want.size ? pct(ratio(hit.length, want.size)) : "—"} | ${note} |`);
  }
  const precision = ratio(tp, nExtracted);
  const recall = ratio(tp, nExpected);
  const md = [
    "# G1: eşleşme raporu — gerçek ilan değerlendirmesi",
    "",
    "Üretici: `web/lib/real-jobs-eval.test.ts` (test her çalıştığında yeniden yazar). Girdi: `web/lib/fixtures/real-jobs-g1.json` (20 gerçek ilan).",
    "Etiketler `labeledBy: model-draft`: ilan metninden kural A–B'ye göre elle yazıldı, **gözden geçirilmeli**. Etiketler çıktıya uydurulmadı; yanlış bulduğunuz etiketi fixture'da düzeltin, test ve bu tablo güncellenir.",
    "",
    `**Genel (mikro ortalama): precision ${pct(precision)} (${tp}/${nExtracted}), recall ${pct(recall)} (${tp}/${nExpected})** · hedef: precision ≥ ${pct(MIN_PRECISION)}, recall ≥ ${pct(MIN_RECALL)}.`,
    `Doğru bulunanların gerekli/tercih tarafı doğru olanı: ${sideOk}/${tp}.`,
    "",
    "G = gerekli, T = tercih edilen. Beklenen: etiket; Bulunan: çıkarıcı çıktısı. Precision = bulunanın doğru oranı, recall = beklenenin bulunma oranı (aynı ilan için gerekli+tercih birlikte).",
    "",
    "| İlan | Kaynak | Beklenen | Bulunan | Precision | Recall | Fark |",
    "|---|---|---|---|---|---|---|",
    ...rows,
    "",
  ].join("\n");
  let old = "";
  try { old = readFileSync(DOC, "utf8"); } catch { /* ilk çalıştırma */ }
  if (old !== md) writeFileSync(DOC, md);
  // Admin "Sağlık" sayfası bu özeti okur. Tarih yalnız sayılar değişince yenilenir (her çalıştırmada commit gürültüsü olmasın).
  const sum = { precision: +precision.toFixed(4), recall: +recall.toFixed(4), ads: ads.length };
  let prev: Partial<typeof sum> & { generatedAt?: string } = {};
  try { prev = JSON.parse(readFileSync(SUMMARY, "utf8")); } catch { /* ilk çalıştırma */ }
  if (prev.precision !== sum.precision || prev.recall !== sum.recall || prev.ads !== sum.ads) writeFileSync(SUMMARY, JSON.stringify({ ...sum, generatedAt: new Date().toISOString() }, null, 2) + "\n");
  console.log(`# gerçek ilan: precision ${pct(precision)} recall ${pct(recall)} (${tp}/${nExtracted}, ${tp}/${nExpected}); taraf doğru ${sideOk}/${tp}`);
  assert.ok(precision >= MIN_PRECISION, `precision ${precision.toFixed(3)} < ${MIN_PRECISION}`);
  assert.ok(recall >= MIN_RECALL, `recall ${recall.toFixed(3)} < ${MIN_RECALL}`);
});
