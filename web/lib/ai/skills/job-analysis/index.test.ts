import assert from "node:assert/strict";
import { test } from "node:test";
import { ANALYSIS_VERSION, flat, haystackOf, quoteFound, rulesAnalysis, type AnalysisInput, type JobAnalysis } from "../../../job-analysis";
import { skillName } from "../../../skills";
import { runSkill } from "../../skill";
import { analyseJob, jobAnalysis, validateAnalysis } from "./index";
import { checkWants, FIXTURES } from "./fixtures";

const input = (f: (typeof FIXTURES)[number]): AnalysisInput => ({ title: f.title, description: f.description, source: f.source });
const gida = FIXTURES[0];

test("etiketli örnekler: kural analizi beklenen şartları bulur, her alıntı ilanda birebir geçer", () => {
  for (const f of FIXTURES) {
    const a = rulesAnalysis(input(f));
    const { miss } = checkWants(a, f.expect);
    assert.deepEqual(miss, [], `${f.id}: eksik şartlar`);
    assert.equal(a.isSoftware, f.isSoftware, `${f.id}: isSoftware`);
    if (f.fields) for (const x of f.fields) assert.ok(a.fields.includes(x), `${f.id}: alan ${x}`);
    const hay = haystackOf(f.title, f.description);
    for (const r of [...a.requirements, ...a.responsibilities]) assert.ok(quoteFound(hay, r.quote), `${f.id}: alıntı yok: ${r.quote}`);
    // Kural analizinin kendisi de doğrulayıcıdan geçer (uydurma yok).
    const { rules: _r, ...core } = a; // eslint-disable-line @typescript-eslint/no-unused-vars
    const v = validateAnalysis(core, input(f));
    assert.equal(v?.requirements.length, a.requirements.length, `${f.id}: doğrulayıcı şart düşürdü`);
  }
});

test("Gıda Mühendisi: Technical Documentation değil, eğitim/HACCP/vardiya şartları", () => {
  const a = rulesAnalysis(input(gida));
  assert.equal(a.occupation, "Gıda Mühendisi");
  assert.equal(a.isSoftware, false);
  assert.deepEqual(a.fields, []);
  const edu = a.requirements.find((r) => r.kind === "education");
  assert.deepEqual([edu?.text, edu?.level, edu?.department], ["Gıda Mühendisliği mezunu", "lisans", "Gıda Mühendisliği"]);
  assert.ok(a.requirements.some((r) => r.kind === "certificate" && r.text === "HACCP"));
  assert.ok(a.requirements.some((r) => r.kind === "work_mode" && r.text === "Vardiyalı çalışma"));
  assert.equal(a.responsibilities.length, 3);
  // Puanlama girdileri (rules) değişmez: düzey yazılı olmadığı için reqEdu boş kalır.
  assert.equal(a.rules.reqEdu, null);
});

test("kural analizi: tercih bölümü must=false, bölüm başlıkları sayılmaz, yan haklar atlanır", () => {
  const a = rulesAnalysis(input(FIXTURES.find((f) => f.id === "node-backend")!));
  assert.equal(a.requirements.find((r) => r.text === "Kubernetes")?.must, false);
  assert.equal(a.requirements.find((r) => r.text === "Node.js")?.must, true);
  const q = rulesAnalysis(input(FIXTURES.find((f) => f.id === "qa-en")!));
  assert.ok(!q.requirements.some((r) => /health|remote work/i.test(r.quote))); // yan haklar
});

test("validate: alıntısı ilanda olmayan şart atılır, Türkçe büyük/küçük harf ve boşluk toleransı", () => {
  const a = validateAnalysis(
    {
      requirements: [
        { kind: "certificate", text: "HACCP", quote: "HACCP  ve ISO 22000\nsistemlerine hakim olmak", must: true }, // boşluk/satır farkı
        { kind: "education", text: "Gıda Mühendisliği mezunu", quote: "GIDA MÜHENDİSLİĞİ BÖLÜMÜNDEN MEZUN OLMAK", must: true, level: "lisans", department: "Gıda Mühendisliği" }, // büyük harf
        { kind: "skill", text: "Kubernetes", quote: "Kubernetes deneyimi", must: true }, // uydurma: ilanda yok
        { kind: "skill", text: "Excel", quote: "", must: true }, // boş alıntı
        { kind: "garip", text: "x", quote: "HACCP", must: true }, // geçersiz tür
      ],
      responsibilities: [{ text: "Raporlama", quote: "Üretim süreçlerini izlemek ve raporlamak" }, { text: "Uydurma", quote: "Müşterilerle toplantı yapmak" }],
      occupation: "Gıda Mühendisi",
      isSoftware: false,
      fields: [],
      seniority: "mid",
    } as JobAnalysis,
    input(gida),
  );
  assert.ok(a);
  assert.deepEqual(a.requirements.map((r) => r.text), ["HACCP", "Gıda Mühendisliği mezunu"]);
  assert.deepEqual(a.responsibilities.map((r) => r.text), ["Raporlama"]);
});

test("validate: yıl 0–30'a sıkıştırılır, alanlar geçerli kimlik, becerilere sözlük kimliği bağlanır", () => {
  const n = FIXTURES.find((f) => f.id === "node-backend")!;
  const a = validateAnalysis(
    {
      requirements: [
        { kind: "experience", text: "Deneyim", quote: "En az 5 yıl backend geliştirme deneyimi", must: true, years: 99 },
        { kind: "experience", text: "Deneyim 2", quote: "PostgreSQL bilgisi", must: true, years: -4 },
        { kind: "skill", text: "Node.js", quote: "Node.js, TypeScript ve REST API tasarımında deneyimli olmak", must: true },
        { kind: "skill", text: "Takım çalışması", quote: "PostgreSQL bilgisi", must: false },
        { kind: "language", text: "İngilizce", quote: "İyi derecede İngilizce bilmek", must: true, lang: "İngilizce" },
        { kind: "education", text: "Lisans", quote: "lisans mezunu olmak", must: true, level: "profesör" },
      ],
      responsibilities: [],
      occupation: "Backend Developer",
      isSoftware: true,
      fields: ["backend", "uzay", "backend", "devops"],
      seniority: "wizard",
    } as unknown as JobAnalysis,
    input(n),
  )!;
  assert.deepEqual(a.requirements.filter((r) => r.kind === "experience").map((r) => r.years), [30, 0]);
  const node = a.requirements.find((r) => r.text === "Node.js")!;
  assert.equal(skillName(node.skillIds![0]), "Node.js");
  assert.equal(a.requirements.find((r) => r.text === "Takım çalışması")?.skillIds, undefined); // sözlükte yok: yine de alıntılı şart olarak kalır
  assert.equal(a.requirements.find((r) => r.kind === "language")?.lang, "en");
  assert.equal(a.requirements.find((r) => r.kind === "education")?.level, undefined);
  assert.deepEqual(a.fields, ["backend", "devops"]);
  assert.equal(a.seniority, "unknown");
});

test("validate: yazılım değilse alan boşalır; isSoftware alansız true olamaz", () => {
  const base = { requirements: [{ kind: "skill", text: "HACCP", quote: "HACCP ve ISO 22000", must: true }], responsibilities: [], occupation: "Gıda Mühendisi", seniority: "mid" };
  const a = validateAnalysis({ ...base, isSoftware: true, fields: [] } as unknown as JobAnalysis, input(gida))!;
  assert.equal(a.isSoftware, false);
  const b = validateAnalysis({ ...base, isSoftware: false, fields: ["backend"] } as unknown as JobAnalysis, input(gida))!;
  assert.deepEqual([b.isSoftware, b.fields], [false, []]);
});

test("validate: yapay zekâ gömülü/network dese de meslek etiketi yazılım dışı mühendislikse isSoftware=false (listelerden elenir); gömülü yazılım kalır", () => {
  const base = { requirements: [{ kind: "skill", text: "HACCP", quote: "HACCP ve ISO 22000", must: true }], responsibilities: [], seniority: "mid", isSoftware: true, fields: ["embedded", "network"] };
  const ee = validateAnalysis({ ...base, occupation: "Elektrik Elektronik Mühendisi" } as unknown as JobAnalysis, input(gida))!;
  assert.deepEqual([ee.isSoftware, ee.fields], [false, []]);
  const sw = validateAnalysis({ ...base, occupation: "Gömülü Yazılım Mühendisi" } as unknown as JobAnalysis, { ...input(gida), title: "Gömülü Yazılım Mühendisi" })!;
  assert.deepEqual([sw.isSoftware, sw.fields], [true, ["embedded", "network"]]);
});

test("validate: önemsiz olmayan ilanda geçerli şart kalmazsa reddedilir; kısa ilanda kabul", () => {
  const fake = { requirements: [{ kind: "skill", text: "Kubernetes", quote: "Kubernetes deneyimi", must: true }], responsibilities: [], occupation: "X", isSoftware: false, fields: [], seniority: "unknown" } as unknown as JobAnalysis;
  assert.equal(validateAnalysis(fake, input(gida)), null);
  const short = FIXTURES.find((f) => f.id === "kisa-ilan")!;
  assert.ok(validateAnalysis({ ...fake, requirements: [] }, input(short)));
});

test("runSkill: geçerli model çıktısı 'ai'; uydurma/bozuk çıktı kural yedeğine düşer; AI kapalıysa yedek", async () => {
  const good = { requirements: [{ kind: "certificate", text: "HACCP", quote: "HACCP ve ISO 22000 sistemlerine hakim olmak", must: true }], responsibilities: [], occupation: "Gıda Mühendisi", isSoftware: false, fields: [], seniority: "mid" };
  const r = await analyseJob(input(gida), { chat: async () => good });
  assert.equal(r.source, "ai");
  assert.equal(r.output?.requirements.length, 1);
  const bad = await analyseJob(input(gida), { chat: async () => ({ ...good, requirements: [{ kind: "skill", text: "Rust", quote: "Rust ile sistem programlama", must: true }] }) });
  assert.equal(bad.source, "fallback");
  assert.ok(bad.output!.requirements.length > 3); // kural analizi
  assert.equal((await analyseJob(input(gida), { chat: async () => "saçma" })).source, "fallback");
  assert.equal((await analyseJob(input(gida), { chat: async () => null })).source, "fallback");
  assert.equal((await analyseJob(input(gida), { available: false })).source, "fallback");
});

test("fixture (AI_FIXTURES=1): kural analizinden türetilir, deterministik", async () => {
  const a = await runSkill(jobAnalysis, input(gida), { fixtures: true });
  const b = await runSkill(jobAnalysis, input(gida), { fixtures: true });
  assert.equal(a.source, "fixture");
  assert.deepEqual(a.output, b.output);
  assert.equal(a.output!.occupation, "Gıda Mühendisi");
});

test("istem: ilan metni DESC_CAP'e kırpılır, alan/seviye kimlikleri istemde", () => {
  const { system, user } = jobAnalysis.buildPrompt({ title: "T", description: "x".repeat(20_000), source: "s", company: "Acme" }, jobAnalysis.settings);
  assert.ok(user.length < jobAnalysis.settings.maxInputChars);
  assert.match(system, /backend \(Backend\)/);
  assert.match(system, /new_grad/);
  assert.equal(jobAnalysis.version, ANALYSIS_VERSION);
  assert.equal(flat("GIDA MÜHENDİSLİĞİ"), flat("Gıda Mühendisliği"));
});
