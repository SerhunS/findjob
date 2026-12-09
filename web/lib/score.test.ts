import assert from "node:assert/strict";
import { test } from "node:test";
import { applyTextScores, buildProfileCtx, jobCtxFromAnalysis, requirementLines, textOnlyCtx, experienceYears, fmtScore, prepareJob, scoreFirm, scoreFirmWithoutJobs, firmFromScored, scoreJob, scoreJobs, skillConfidence, type FactRow, type MatchResult, type ProfileCtx, type ScoreJob, type ScoreProfileInput } from "./score";
import { detectFields } from "./fields";
import { ANALYSIS_VERSION, contentHash, rulesAnalysis } from "./job-analysis";
import { COMPONENT_KEYS, DEFAULT_WEIGHTS, parseWeights, type Weights } from "./score-weights";

const NOW = new Date("2026-03-15T12:00:00Z");
const day = 86_400_000;
const input = (o: Partial<ScoreProfileInput> = {}): ScoreProfileInput => ({ seniority: ["junior"], fields: ["backend"], remoteOk: true, languages: [], ...o });
const prof = (o: Partial<ScoreProfileInput> = {}, facts: FactRow[] = [], w?: Weights): ProfileCtx => buildProfileCtx(input(o), facts, w, NOW);
const job = (o: Partial<ScoreJob> = {}): ScoreJob => ({ title: "Backend Developer", description: "", fields: ["backend"], seniority: "junior", remote: false, firstSeenAt: NOW, source: "kariyer", ...o });
const run = (p: ProfileCtx, j: ScoreJob): MatchResult => scoreJobs(p, [j], NOW)[0]!;
const skillFact = (...items: string[]): FactRow => ({ kind: "skill", data: { category: "Araçlar", items } });
const exp = (title: string, start: string, end: string, bullets: string[] = []): FactRow => ({ kind: "experience", data: { company: "X", title, start, end, bullets } });

// ---- Deneyim yılı ----
test("deneyim yılı: tek kayıt ay sayısı/12 (bitiş ayı dahil)", () => {
  assert.equal(experienceYears([exp("Dev", "2024-01", "2024-12")], NOW), 1);
  assert.equal(experienceYears([exp("Dev", "2024-01", "2025-06")], NOW), 1.5);
});

test("deneyim yılı: çakışan aylar bir kez sayılır", () => {
  const f = [exp("A", "2023-01", "2023-12"), exp("B", "2023-07", "2024-06")];
  assert.equal(experienceYears(f, NOW), 1.5);
});

test("deneyim yılı: staj yarım sayılır; tam zamanlıyla çakışan staj ayı tam sayılır", () => {
  assert.equal(experienceYears([exp("Yazılım Stajyeri", "2024-01", "2024-12")], NOW), 0.5);
  assert.equal(experienceYears([exp("Software Engineering Intern", "2024-01", "2024-12"), exp("Dev", "2024-01", "2024-06")], NOW), 0.5 + 0.25);
});

test("deneyim yılı: bitişi boş kayıt şimdiye kadar sürer; gelecekteki bitiş şimdiyle kırpılır; geçersiz ay yok sayılır", () => {
  assert.equal(experienceYears([exp("Dev", "2025-03", "")], NOW), 1.0 + 1 / 12); // 2025-03 .. 2026-03 = 13 ay
  assert.equal(experienceYears([exp("Dev", "2025-03", "2030-01")], NOW), 13 / 12);
  assert.equal(experienceYears([exp("Dev", "bozuk", "2024-01")], NOW), 0);
  assert.equal(experienceYears([], NOW), 0);
});

// ---- Deneyim bileşeni ----
const expPts = (p: ProfileCtx, j: Partial<ScoreJob>) => run(p, job(j)).components.experience;
// Bugünden geriye `months` ay süren, hâlâ süren tek deneyim kaydı.
const withYears = (months: number) => {
  const i = NOW.getFullYear() * 12 + NOW.getMonth() - (months - 1);
  return prof({}, [exp("Dev", `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`, "")]);
};

test("deneyim eğrisi: istenen 3 yıl, kullanıcı 1,5 yıl -> 10,6/15", () => {
  const p = withYears(18);
  assert.equal(p.userYears, 1.5);
  const r = run(p, job({ description: "Requirements:\n3+ years of experience" }));
  assert.equal(r.components.experience, 10.6);
  assert.equal(r.experience.requiredYears, 3);
  assert.equal(r.experience.userYears, 1.5);
});

test("deneyim eğrisi: yeterli yıl tam puan; yarısı sqrt(0,5); sıfır yıl 0", () => {
  assert.equal(expPts(withYears(36), { description: "Requirements:\n3 years of experience" }), 15);
  assert.equal(expPts(prof({ seniority: ["new_grad"] }), { description: "Requirements:\n2 years of experience", seniority: "new_grad" }), 0);
});

test("deneyim eğrisi: istenenin 2 katını aşan deneyimde hafif ceza, tabanı %70", () => {
  const p10 = withYears(120);
  const pts = expPts(p10, { description: "Requirements:\n3 years of experience", seniority: "unknown" });
  assert.ok(pts < 15 && pts >= 10.5, String(pts));
  assert.equal(expPts(withYears(72), { description: "Requirements:\n3 years of experience", seniority: "unknown" }), 15); // tam 2 katı: ceza yok
});

test("deneyim: yıl istenmiyorsa seviye uyumu 15; bitişik 7,5; iki uzak 0; belirsiz 10,5", () => {
  const p = prof();
  assert.equal(expPts(p, { seniority: "junior" }), 15);
  assert.equal(expPts(p, { seniority: "mid" }), 7.5);
  assert.equal(expPts(p, { seniority: "new_grad" }), 7.5);
  assert.equal(expPts(p, { seniority: "senior" }), 0);
  assert.equal(expPts(p, { seniority: "intern" }), 0);
  assert.equal(expPts(p, { seniority: "unknown" }), 10.5);
});

test("deneyim kaydı yoksa yıl seviyeden tahmin edilir ve 'estimated' işaretlenir", () => {
  const p = prof({ seniority: ["mid"] });
  assert.equal(p.userYears, 3);
  assert.equal(run(p, job({ seniority: "mid" })).experience.estimated, true);
  assert.equal(run(withYears(12), job()).experience.estimated, false);
});

// ---- Kesin elemeler ----
test("kesin eleme: kapalı ilan null", () => {
  assert.equal(run0(prof(), job({ closedAt: NOW })), null);
});
function run0(p: ProfileCtx, j: ScoreJob) {
  return scoreJobs(p, [j], NOW)[0];
}

test("kesin eleme: seviye uzaklığı > 2 null; tam 2 elenmez", () => {
  assert.equal(run0(prof({ seniority: ["intern"] }), job({ seniority: "senior" })), null);
  assert.equal(run0(prof({ seniority: ["intern"] }), job({ seniority: "mid" })), null);
  assert.notEqual(run0(prof({ seniority: ["intern"] }), job({ seniority: "junior" })), null);
  assert.equal(run0(prof({ seniority: ["senior"] }), job({ seniority: "new_grad" })), null);
  assert.notEqual(run0(prof({ seniority: ["senior"] }), job({ seniority: "junior" })), null);
  assert.notEqual(run0(prof({ seniority: ["intern", "senior"] }), job({ seniority: "mid" })), null); // en yakın seviye sayılır
  assert.notEqual(run0(prof(), job({ seniority: "unknown" })), null);
});

// ---- Beceri ----
const BE = [skillFact("Python", "Docker", "PostgreSQL")];

test("beceri: gerekli ikiye sayılır; var/eksik listeleri bölümlere göre", () => {
  const d = "Requirements:\n- Python\n- Kafka\nNice to have:\n- Docker\n- Kubernetes";
  const r = run(prof({}, BE), job({ description: d }));
  assert.deepEqual(r.matched, { required: ["Python"], preferred: ["Docker"] });
  assert.deepEqual(r.missing, { required: ["Kafka"], preferred: ["Kubernetes"] });
  // ağırlık: gerekli 2×2 + tercih 1×2 = 6; eşleşen 2 + 1 = 3 -> 0,5 × 35
  assert.equal(r.components.skills, 17.5);
});

test("beceri: 'gerekli' bölümü yoksa ilanda anılan her beceri gerekli sayılır; varsa görev bölümündeki teknoloji tercih, giriş (hakkımızda) yok sayılır", () => {
  const free = run(prof({}, BE), job({ description: "We use Python and Kafka daily." }));
  assert.deepEqual(free.matched.required, ["Python"]);
  assert.deepEqual(free.missing.required, ["Kafka"]);
  // G1: başlıktan önceki giriş paragrafı "hakkımızda" sayılır (eskiden tercih sayılırdı); görev bölümündeki somut teknoloji tercihtir.
  const sec = run(prof({}, BE), job({ description: "Responsibilities:\n- Work with Kafka daily.\nRequirements:\n- Python" }));
  assert.deepEqual(sec.matched.required, ["Python"]);
  assert.deepEqual(sec.missing.preferred, ["Kafka"]);
  assert.deepEqual(sec.missing.required, []);
  const intro = run(prof({}, BE), job({ description: "We use Kafka daily.\nRequirements:\n- Python" }));
  assert.deepEqual(intro.missing.preferred, []);
  assert.deepEqual(intro.missing.required, []);
});

test("beceri: başlıktaki beceri gerekli sayılır; eşanlamlılar (k8s, JS) eşleşir", () => {
  const r = run(prof({}, [skillFact("Kubernetes", "JS")]), job({ title: "Kubernetes Engineer", description: "Requirements:\n- k8s\n- JavaScript" }));
  assert.deepEqual(r.matched.required.sort(), ["JavaScript", "Kubernetes"]);
  assert.equal(r.components.skills, 28); // 2 beceri: güven 0,8 × 35
  const three = run(prof({}, [skillFact("Kubernetes", "JS", "Docker")]), job({ title: "Kubernetes Engineer", description: "Requirements:\n- k8s\n- JavaScript\n- Docker" }));
  assert.equal(three.components.skills, 35);
});

test("beceri: kullanıcı becerileri deneyim/proje maddelerinden de çıkar", () => {
  const p = prof({}, [exp("Developer", "2024-01", "2024-12", ["Built services with Node.js and PostgreSQL"]), { kind: "project", data: { name: "Bot", tech: ["Redis"], description: "Docker ile paketlendi" } }]);
  const r = run(p, job({ description: "Requirements:\nNode.js, PostgreSQL, Redis, Docker, Kafka" }));
  assert.deepEqual(r.matched.required.sort(), ["Docker", "Node.js", "PostgreSQL", "Redis"]);
  assert.deepEqual(r.missing.required, ["Kafka"]);
});

test("beceri: ilanda tanınan beceri yoksa nötr (yarım); kullanıcının hiç becerisi yoksa 0", () => {
  assert.equal(run(prof({}, BE), job({ description: "Güler yüzlü ekip arkadaşı." })).components.skills, 17.5);
  assert.equal(run(prof(), job({ description: "Requirements:\nPython" })).components.skills, 0);
});

test("beceri: nedenler 'N beceri eşleşti: a, b, c…' biçiminde", () => {
  const r = run(prof({}, [skillFact("Python", "Docker", "Kafka", "Redis")]), job({ description: "Python Docker Kafka Redis" }));
  assert.ok(r.reasons.includes("4 beceri eşleşti: Python, Docker, Kafka…"), r.reasons.join("|"));
});

// ---- Rol ----
const rolePts = (p: ProfileCtx, j: Partial<ScoreJob>) => run(p, job(j)).components.role;

test("rol: seçili alanla tam eşleşme 15; ilgili alan 7,5; ilgisiz 0", () => {
  const p = prof();
  assert.equal(rolePts(p, { fields: ["backend"] }), 15);
  assert.equal(rolePts(p, { fields: ["fullstack"], title: "Fullstack Developer" }), 7.5);
  assert.equal(rolePts(p, { fields: ["game"], title: "Game Developer" }), 0);
  assert.equal(rolePts(p, { fields: ["fullstack", "backend"] }), 15);
});

test("rol: geçmiş unvanlardan gelen alan ~0,8-0,9 (seçili değil ama deneyimli)", () => {
  const p = prof({ fields: ["backend"] }, [exp("Network Engineer", "2023-01", "2023-12")]);
  assert.equal(rolePts(p, { fields: ["network"], title: "Network Administrator", seniority: "junior" }), 13.5); // 0,8 taban + yarım unvan örtüşmesinin 0,2 payı
});

test("rol: unvan örtüşmesi alanı olmayan ilanda da puan verir (bulanık)", () => {
  const p = prof({ fields: ["backend"] }, [exp("Test Automation Engineer", "2023-01", "2023-12")]);
  const hit = rolePts(p, { fields: [], title: "Automation Architect" });
  assert.ok(hit > 0 && hit < 15, String(hit));
  assert.equal(rolePts(p, { fields: [], title: "Muhasebe Uzmanı" }), 0);
});

test("rol: all_engineering (tüm yazılım ve bilgisayar alanları) 12 alandan birine sahip ilana tam; mühendis unvanlı ama alanı boş ilana 0", () => {
  const p = prof({ fields: ["all_engineering"], profession: "computer_software", seniority: ["intern"] });
  assert.equal(p.fields.length, 12); // profil bağlamında mesleğin somut alanlarına açılır (expandFields)
  assert.ok(!p.fields.includes("all_engineering"));
  for (const f of ["frontend", "backend", "it_support", "game", "embedded"]) assert.equal(rolePts(p, { fields: [f], seniority: "intern" }), 15, f);
  assert.equal(rolePts(p, { title: "Makine Mühendisliği Stajı", fields: [], seniority: "intern" }), 0);
  assert.equal(rolePts(p, { title: "Gıda Mühendisi", fields: [], seniority: "intern" }), 0);
  assert.equal(rolePts(p, { title: "Satış Danışmanı", fields: [], seniority: "intern" }), 0);
});

// ---- S-3 / S-4: ilgisiz ilan şişmesi ----
const GIDA = job({ title: "Gıda Mühendisi", description: "Requirements:\n- Technical Documentation", fields: [], seniority: "mid" });
const OTOKOC = job({ title: "Otokoç Kamyon-Mekanik Mobil Teknisyeni", description: "Requirements:\n- Maintenance", fields: detectFields("Otokoç Kamyon-Mekanik Mobil Teknisyeni"), seniority: "mid" });
const SW_FACTS = [skillFact("Technical Documentation", "Maintenance", "Python")];

test("S-3: yazılım profili (all_engineering ve backend) 'Gıda Mühendisi' ilanını almaz; puanlansa bile en çok %40", () => {
  for (const fields of [["all_engineering"], ["backend"]]) {
    const p = prof({ fields, seniority: ["mid"] }, SW_FACTS);
    const r = run(p, GIDA);
    assert.equal(r.components.role, 0);
    assert.ok(r.total0to100 <= 40, `${fields}: ${r.total0to100}`);
    assert.ok(r.reasons.includes("Alan uyumu yok"));
    const sum = COMPONENT_KEYS.reduce((s, k) => s + r.components[k], 0);
    assert.ok(Math.abs(sum - r.total0to100) < 0.31, `${sum} vs ${r.total0to100}`); // sınır bileşenleri orantılı küçültür
  }
});

test("S-4: 'Kamyon-Mekanik Mobil Teknisyeni' Mobil alanı almaz ve yazılım profilinde en çok %40", () => {
  assert.deepEqual(OTOKOC.fields, []);
  for (const fields of [["all_engineering"], ["backend"], ["mobile"]]) {
    const r = run(prof({ fields, seniority: ["mid"] }, SW_FACTS), OTOKOC);
    assert.ok(r.total0to100 <= 40, `${fields}: ${r.total0to100}`);
  }
});

test("beceri güveni: tanınan beceri 3'ten azsa oran küçülür (1 -> en çok 0,6; 2 -> 0,8); 3 ve üstü tam", () => {
  assert.deepEqual([1, 2, 3, 5].map(skillConfidence), [0.6, 0.8, 1, 1]);
  const have = prof({}, [skillFact("Python", "Docker", "Kafka")]);
  assert.equal(run(have, job({ description: "Requirements:\n- Python" })).components.skills, 21); // 0,6 × 35
  assert.equal(run(have, job({ description: "Requirements:\n- Python\n- Docker" })).components.skills, 28);
  assert.equal(run(have, job({ description: "Requirements:\n- Python\n- Docker\n- Kafka" })).components.skills, 35);
  assert.equal(run(prof(), job({ description: "Requirements:\n- Python" })).components.skills, 0); // beceri yoksa yine 0
});

test("alan uyumu olmayan ilanın üst sınırı yalnız rol 0 iken uygulanır (rolü olan ilan etkilenmez)", () => {
  const p = prof({ seniority: ["mid"] }, SW_FACTS);
  const ok = run(p, job({ title: "Backend Developer", description: "Requirements:\n- Python\n- Technical Documentation\n- Maintenance", seniority: "mid" }));
  assert.ok(ok.total0to100 > 40, String(ok.total0to100));
  assert.ok(!ok.reasons.includes("Alan uyumu yok"));
});

// ---- Koşullar ----
test("koşul: uzaktan ilan + uzaktan istemeyen profil -> ✗ ve 4 puan kaybı", () => {
  const p = prof({ remoteOk: false });
  const r = run(p, job({ remote: true }));
  assert.deepEqual(r.conditions.find((c) => c.label === "Uzaktan çalışma"), { label: "Uzaktan çalışma", ok: false });
  assert.equal(r.components.conditions, 6);
  assert.equal(run(prof(), job({ remote: true })).components.conditions, 10);
  assert.ok(run(prof(), job({ remote: true })).reasons.includes("Uzaktan ✓"));
});

test("koşul: ilan dili profilde yoksa ✗; profilde dil yoksa Türkçe/İngilizce varsayılır", () => {
  const en = "We are looking for a developer with experience in the team and our skills.";
  assert.ok(run(prof(), job({ description: en })).conditions.some((c) => c.label === "Dil: İngilizce" && c.ok));
  const de = run(prof({ languages: ["Türkçe"] }), job({ description: en }));
  assert.ok(de.conditions.some((c) => c.label === "Dil: İngilizce" && !c.ok));
  assert.ok(de.reasons.includes("Dil: İngilizce ✗"));
  assert.equal(de.components.conditions, 7);
});

test("koşul: açıkça istenen dil (Almanca) profilde yoksa ✗; dil gerçeği (language fact) sayılır", () => {
  const d = "Aranan Nitelikler:\nİleri düzeyde Almanca bilgisi";
  assert.ok(run(prof(), job({ description: d })).conditions.some((c) => c.label === "Dil: Almanca" && !c.ok));
  const p = prof({}, [{ kind: "language", data: { name: "Almanca", level: "B2" } }]);
  assert.ok(run(p, job({ description: d })).conditions.some((c) => c.label === "Dil: Almanca" && c.ok));
});

test("koşul: eğitim şartı: lisans isteyen ilana lisans/yüksek lisans ✓; kayıt yoksa koşul listelenmez", () => {
  const d = "Requirements:\nBachelor's degree in Computer Engineering";
  const bs = prof({}, [{ kind: "education", data: { school: "MCBU", degree: "Bilgisayar Mühendisliği" } }]);
  assert.deepEqual(run(bs, job({ description: d })).conditions.filter((c) => c.label.startsWith("Eğitim")), [{ label: "Eğitim: Lisans", ok: true }]);
  const hs = prof({}, [{ kind: "education", data: { school: "Anadolu Lisesi", degree: "Lise" } }]);
  assert.ok(run(hs, job({ description: d })).conditions.some((c) => c.label === "Eğitim: Lisans" && !c.ok));
  assert.equal(run(prof(), job({ description: d })).conditions.filter((c) => c.label.startsWith("Eğitim")).length, 0);
});

// ---- Tazelik ve güven ----
const freshPts = (j: Partial<ScoreJob>, w?: Weights) => run(prof({}, [], w), job(j)).components.freshness;

test("tazelik: yarı ömür 14 gün; bugün 6 + kaynak; 14 gün önce yarısı", () => {
  assert.equal(freshPts({ source: "greenhouse:acme", firstSeenAt: NOW }), 8); // 6 + 0 + 2
  assert.equal(freshPts({ source: "greenhouse:acme", firstSeenAt: new Date(NOW.getTime() - 14 * day) }), 5); // 3 + 2
  assert.equal(freshPts({ source: "greenhouse:acme", firstSeenAt: new Date(NOW.getTime() - 28 * day) }), 3.5); // 1,5 + 2
});

test("tazelik: postedAt firstSeenAt'tan önce gelir; tarih yoksa yarım; doğrulanmış +2; bilinmeyen kaynak 0,8", () => {
  assert.equal(freshPts({ source: "x", postedAt: new Date(NOW.getTime() - 14 * day), firstSeenAt: NOW }), 3.8);
  assert.equal(freshPts({ source: "x", firstSeenAt: null }), 3.8);
  assert.equal(freshPts({ source: "x", verified: true }), 8.8);
  assert.ok(run(prof(), job({ verified: true })).reasons.includes("Doğrulandı ✓"));
});

test("tazelik: yarı ömür ağırlıktan okunur", () => {
  const w = { ...DEFAULT_WEIGHTS, halfLifeDays: 7 };
  assert.equal(freshPts({ source: "greenhouse", firstSeenAt: new Date(NOW.getTime() - 7 * day) }, w), 5);
});

// ---- Toplam, ağırlıklar, çıktı biçimi ----
test("çıktı biçimi: toplam bileşenlerin toplamı, alanlar tam", () => {
  const r = run(prof({}, BE), job({ description: "Requirements:\n- Python\n- 2 years of experience" }));
  const sum = COMPONENT_KEYS.reduce((s, k) => s + r.components[k], 0);
  assert.ok(Math.abs(sum - r.total0to100) < 0.31, `${sum} vs ${r.total0to100}`);
  assert.ok(r.total0to100 > 0 && r.total0to100 <= 100);
  assert.deepEqual(Object.keys(r).sort(), ["components", "conditions", "confidence", "confidenceNote", "experience", "matched", "missing", "reasons", "requirements", "total0to100"]);
  assert.deepEqual(Object.keys(r.components).sort(), [...COMPONENT_KEYS].sort());
});

test("tam eşleşme yüksek, alakasız ilan düşük", () => {
  const p = prof({}, [skillFact("Python", "Docker"), exp("Backend Developer", "2024-03", "2025-12", ["Python ile REST API"])]);
  const good = run(p, job({ title: "Backend Developer (Python)", description: "Requirements:\n- Python\n- Docker", source: "greenhouse:a", verified: true }));
  const bad = run(p, job({ title: "Game Developer", fields: ["game"], seniority: "mid", description: "Requirements:\n- Unity\n- C#", source: "x", firstSeenAt: new Date(NOW.getTime() - 60 * day) }));
  assert.ok(good.total0to100 >= 85, String(good.total0to100));
  assert.ok(bad.total0to100 <= 40, String(bad.total0to100));
});

test("ağırlıklar: yalnız rol ağırlıklıysa toplam rol payına eşit; ağırlık toplamı 100 olmak zorunda değil", () => {
  const w = { ...DEFAULT_WEIGHTS, skills: 0, experience: 0, text: 0, conditions: 0, freshness: 0, role: 7 };
  assert.equal(run(prof({}, [], w), job()).total0to100, 100);
  assert.equal(run(prof({}, [], w), job({ fields: ["game"], title: "Game Developer" })).total0to100, 0);
});

test("ağırlıklar: requiredBoost beceri payını değiştirir", () => {
  const d = "Requirements:\n- Python\n- Kafka\nNice to have:\n- Docker";
  const p1 = prof({}, [skillFact("Python")], { ...DEFAULT_WEIGHTS, requiredBoost: 1 });
  const p3 = prof({}, [skillFact("Python")], { ...DEFAULT_WEIGHTS, requiredBoost: 3 });
  assert.equal(run(p1, job({ description: d })).components.skills, 11.7); // 1/3 × 35
  assert.equal(run(p3, job({ description: d })).components.skills, 15); // 3/7 × 35
});

test("parseWeights: geçersiz alanlar varsayılana düşer; negatif/NaN/dize reddedilir; hepsi sıfırsa varsayılan", () => {
  assert.deepEqual(parseWeights(null), DEFAULT_WEIGHTS);
  const w = parseWeights({ skills: 50, role: -1, text: "x", experience: NaN, halfLifeDays: 0, bilinmeyen: 9 });
  assert.equal(w.skills, 50);
  assert.equal(w.role, DEFAULT_WEIGHTS.role);
  assert.equal(w.text, DEFAULT_WEIGHTS.text);
  assert.equal(w.halfLifeDays, DEFAULT_WEIGHTS.halfLifeDays);
  const zero = parseWeights({ skills: 0, role: 0, experience: 0, text: 0, conditions: 0, freshness: 0 });
  assert.deepEqual(zero, DEFAULT_WEIGHTS);
  assert.equal(parseWeights({ skills: 10 }, { ...DEFAULT_WEIGHTS, role: 99 }).role, 99); // taban kullanıcı satırı için genel satır olabilir
});

test("varsayılan ağırlıklar toplamı 100 (35+15+15+15+10+10)", () => {
  assert.equal(COMPONENT_KEYS.reduce((s, k) => s + DEFAULT_WEIGHTS[k], 0), 100);
});

// ---- Metin (BM25) ----
test("metin: küme içinde profile en yakın ilan en yüksek metin puanını alır", () => {
  const p = prof({}, [exp("Backend Developer", "2024-01", "2025-06", ["Django ile REST API geliştirdim", "PostgreSQL sorgu optimizasyonu", "Celery ile kuyruk işleri"])]);
  const rs = scoreJobs(p, [job({ title: "Backend Developer", description: "Django REST API PostgreSQL Celery kuyruk geliştirme" }), job({ title: "Muhasebe", fields: [], description: "Fatura bordro defter kayıtları" })], NOW);
  assert.ok(rs[0]!.components.text > 10 && rs[1]!.components.text === 0, JSON.stringify([rs[0]!.components.text, rs[1]!.components.text]));
});

test("metin: tek başına scoreJob çağrısı (küme yok) metin puanı 0 sayar; applyTextScores sonrası dolar", () => {
  const p = prof({}, [skillFact("Python", "Django")]);
  const ctx = prepareJob(job({ description: "Python Django developer" }), NOW);
  assert.equal(scoreJob(p, ctx)!.components.text, 0);
  applyTextScores(p, [ctx]);
  assert.ok(scoreJob(p, ctx)!.components.text > 0);
});

// ---- Saflık, hız, sıralama ----
test("saf ve deterministik: aynı girdi aynı çıktı; girdi değişmez", () => {
  const p = prof({}, BE);
  const j = job({ description: "Requirements:\n- Python\n- 2 years of experience" });
  const snap = JSON.stringify(j);
  assert.deepEqual(run(p, j), run(p, j));
  assert.equal(JSON.stringify(j), snap);
});

test("scoreJobs: girdi sırasını korur, elenenler null", () => {
  const rs = scoreJobs(prof(), [job(), job({ closedAt: NOW }), job({ seniority: "senior" }), job({ seniority: "mid" })], NOW);
  assert.deepEqual(rs.map((r) => r === null), [false, true, false, false]);
  assert.ok(rs[0]!.total0to100 > rs[2]!.total0to100);
});

test("hız: 1500 ilan (4 KB açıklama) hazırlama + puanlama birkaç saniyeyi geçmez", () => {
  const desc = "Requirements:\n- Python, Django, PostgreSQL, Docker ve Kubernetes bilgisi\n- 3 yıl deneyim\n".repeat(60).slice(0, 4000);
  const jobs = Array.from({ length: 1500 }, (_, i) => job({ title: `Backend Developer ${i}`, description: desc }));
  const t = Date.now();
  const rs = scoreJobs(prof({}, BE), jobs, NOW);
  const ms = Date.now() - t;
  assert.equal(rs.length, 1500);
  assert.ok(ms < 4000, `${ms} ms`);
});

// ---- Firma ----
test("firma: en iyi ilan + doğrulandıysa +5, üst sınır 100; ilan sırası en uygun önce, elenen sonda", () => {
  const p = prof({ seniority: ["senior"] }, BE);
  const jobs = [{ id: "a", ...job({ fields: ["game"], title: "Game Developer", seniority: "senior" }) }, { id: "b", ...job({ description: "Requirements:\n- Python", seniority: "senior" }) }, { id: "c", ...job({ seniority: "new_grad" }) }];
  const f = scoreFirm(p, jobs, { verified: true, name: "Acme" })!;
  assert.equal(f.bestJobId, "b");
  assert.deepEqual(f.order, ["b", "a", "c"]);
  const plain = scoreFirm(p, jobs, { verified: false, name: "Acme" })!;
  assert.equal(f.score - plain.score, 5);
  assert.ok(f.reasons.includes("Doğrulandı ✓"));
  assert.ok(f.score <= 100);
});

test("firma: tüm ilanlar elenirse null; ilansız firma ad/kanıttan rol ve beceri alır, eşleşme yoksa null", () => {
  const p = prof({ fields: ["mobile"] }, [skillFact("Docker")]);
  assert.equal(scoreFirm(prof(), [{ id: "x", ...job({ closedAt: NOW }) }], { verified: false, name: "Z" }), null);
  const f = scoreFirm(p, [], { verified: false, name: "Fidan Mobil" })!;
  assert.ok(f.score > 30 && f.score <= 70, String(f.score));
  assert.equal(scoreFirm(prof(), [], { verified: false, name: "Boş Havuz Ltd" }), null);
  const sk = scoreFirm(p, [], { verified: true, name: "Boş Havuz Ltd", evidence: "Docker uzmanı ekip" })!;
  assert.ok(sk.score > 0 && sk.score <= 75, String(sk.score));
});

test("profil bağlamı: dil gerçeği ve profil dilleri birleşir; boşsa tr+en; becerisi olmayan profil çökmez", () => {
  assert.deepEqual([...prof().langs].sort(), ["en", "tr"]);
  assert.deepEqual([...prof({ languages: ["Almanca"] }).langs], ["de"]);
  assert.deepEqual([...prof({ languages: ["Almanca"] }, [{ kind: "language", data: { name: "English" } }]).langs].sort(), ["de", "en"]);
  assert.equal(prof({}, [{ kind: "skill", data: null }, { kind: "experience", data: { bullets: 5 } }]).skills.size, 0);
});

test("fmtScore Türkçe ondalık", () => {
  assert.equal(fmtScore(8.5), "8,5");
  assert.equal(fmtScore(8), "8");
});

test("firma puanı = ortak BM25 kümesindeki en iyi ilan puanı (+5 doğrulandıysa); firmanın kendi küçük kümesine göre şişmez", () => {
  const p = prof({ seniority: ["mid"] }, [skillFact("Python", "Docker", "Kafka"), exp("Backend Developer", "2024-01", "2025-12", ["Django REST API PostgreSQL Celery kuyruk geliştirme"])]);
  const text = (n: string) => `${n} Django REST API PostgreSQL Celery kuyruk`;
  // Küme: A firması tek, vasat eşleşen ilan; B firması çok iyi eşleşen ilan + dolgu ilanlar.
  const all = [
    { id: "a1", ...job({ title: "Backend Developer", description: "Requirements:\n- Python\n- Docker\n- Kafka\nGüler yüzlü ekip, ofis, yan haklar.", seniority: "mid" }) },
    { id: "b1", ...job({ title: "Backend Developer", description: `Requirements:\n- Python\n- Docker\n- Kafka\n${text("Django")} ${text("Django")}`, seniority: "mid" }) },
    { id: "b2", ...job({ title: "Backend Developer", description: "Requirements:\n- Python\n- Docker\n- Kafka", seniority: "mid" }) },
  ];
  const rs = scoreJobs(p, all, NOW); // /ilanlar: tek ortak küme
  const own = scoreJobs(p, [all[0]], NOW); // firmanın kendi kümesi: tek ilan, BM25 normalleşmesi şişirir
  assert.ok(own[0]!.components.text >= rs[0]!.components.text);
  assert.ok(own[0]!.total0to100 > rs[0]!.total0to100, `${own[0]!.total0to100} ${rs[0]!.total0to100}`);
  const a = firmFromScored([all[0]], [rs[0]], false)!;
  assert.equal(a.score, Math.round(rs[0]!.total0to100));
  const b = firmFromScored([all[1], all[2]], [rs[1], rs[2]], true)!;
  assert.equal(b.score, Math.min(100, Math.round(Math.max(rs[1]!.total0to100, rs[2]!.total0to100)) + 5));
  assert.equal(b.bestJobId, "b1");
  assert.ok(a.score < b.score);
  // scoreFirm (tek firma) ilansız firmada scoreFirmWithoutJobs ile aynı
  assert.deepEqual(scoreFirm(p, [], { verified: false, name: "Fidan Mobil" }), scoreFirmWithoutJobs(p, { verified: false, name: "Fidan Mobil" }));
});

// ---- v3: istek bazlı puan (job_analysis), güven, tek puanlama yolu ----
const NODE_AD = `Backend Developer (Node.js)

Aranan Nitelikler:
- En az 3 yıl deneyim
- Node.js ve TypeScript bilgisi
- PostgreSQL ve Docker deneyimi
- Bilgisayar Mühendisliği lisans mezunu
- İyi derecede İngilizce

Tercih Sebebi:
- Redis bilgisi`;
const NODE_FACTS: FactRow[] = [
  skillFact("Node.js", "TypeScript", "PostgreSQL", "Docker", "Redis"),
  exp("Backend Developer", "2022-01", "", ["Node.js ve TypeScript ile REST API, PostgreSQL ve Docker"]),
  { kind: "education", data: { school: "MCBU", degree: "Bilgisayar Mühendisliği, Lisans" } },
  { kind: "language", data: { name: "İngilizce" } },
];

test("Node.js backend ilanı, Node.js profilinde en az %80; istek satırları ✓ ve nedenli", () => {
  const p = prof({ seniority: ["mid"] }, NODE_FACTS);
  const r = run(p, job({ title: "Backend Developer (Node.js)", description: NODE_AD, seniority: "mid" }));
  assert.ok(r.total0to100 >= 80, String(r.total0to100));
  const lines = r.requirements!;
  assert.ok(lines.length >= 6, String(lines.length));
  assert.ok(lines.every((l) => l.status === "ok" && l.reason.length > 5), JSON.stringify(lines.filter((l) => l.status !== "ok")));
  assert.equal(r.confidence, "low"); // kural analizi: güven düşük (yapay zekâ okumadı)
});

test("Gıda ilanı yazılım profilinde puanlanırsa eğitim isteği ✗ ve bölüm nedeni yazar", () => {
  const ad = "Gıda Mühendisliği bölümünden mezun, en az 2 yıl deneyimli, HACCP bilgisine sahip, vardiyalı çalışabilecek adaylar aranıyor.\n\nAranan Nitelikler:\n- Gıda Mühendisliği lisans mezunu\n- HACCP bilgisi\n- Vardiyalı çalışma";
  const p = prof({ seniority: ["mid"], fields: ["backend"] }, NODE_FACTS);
  const r = run(p, job({ title: "Gıda Mühendisi", description: ad, fields: [], seniority: "mid" }));
  const edu = r.requirements!.find((l) => l.kind === "education")!;
  assert.equal(edu.status, "missing");
  assert.match(edu.reason, /Gıda Mühendisliği mezunu istiyor; sen Bilgisayar Mühendisliği/);
  assert.equal(r.requirements!.find((l) => l.text === "HACCP")!.status, "unknown");
  assert.ok(r.total0to100 <= 40);
});

test("güven: 3'ten az istek ya da yalnız kural analizi düşük; yapay zekâ analizi ve ≥ 3 istek normal", () => {
  const p = prof({}, BE);
  const few = run(p, job({ description: "Requirements:\n- Python" }));
  assert.equal(few.confidence, "low");
  assert.equal(few.confidenceNote, "İlanda az istek bulundu, puan kesin değil");
  const j = job({ title: "Backend Developer", description: NODE_AD });
  const stored = rulesAnalysis({ title: j.title, description: j.description!, source: "" });
  const ai = { version: ANALYSIS_VERSION, source: "ai" as const, contentHash: contentHash(j.title, j.description), data: stored };
  const ctx = prepareJob(j, NOW, ai);
  assert.equal(ctx.analysisSource, "ai");
  applyTextScores(p, [ctx]);
  const r = scoreJob(p, ctx)!;
  assert.equal(r.confidence, "normal");
  assert.equal(r.confidenceNote, undefined);
});

test("tek puanlama yolu: scoreJobs, jobCtxFromAnalysis + scoreJob ve saklı analizle prepareJob aynı sayıları verir; içerik özeti tutmayan saklı analiz yok sayılır", () => {
  const p = prof({ seniority: ["mid"] }, NODE_FACTS);
  const js = [job({ id: "a", title: "Backend Developer (Node.js)", description: NODE_AD, seniority: "mid" }), job({ id: "b", description: "Requirements:\n- Python\n- Kafka\n- 5 years of experience" }), job({ id: "c", title: "Frontend Developer", fields: ["frontend"], description: "React, CSS" })];
  const direct = scoreJobs(p, js, NOW);
  const stored = new Map(js.map((j) => [j.id!, { version: ANALYSIS_VERSION, source: "rules" as const, contentHash: contentHash(j.title, j.description), data: JSON.parse(JSON.stringify(rulesAnalysis({ title: j.title, description: j.description!, source: "" }))) }]));
  const viaStore = scoreJobs(p, js, NOW, stored);
  const ctxs = js.map((j) => jobCtxFromAnalysis(j, stored.get(j.id!)!.data, NOW));
  applyTextScores(p, ctxs);
  const viaCtx = ctxs.map((c) => scoreJob(p, c));
  assert.deepEqual(viaStore, direct);
  assert.deepEqual(viaCtx, direct);
  // Bayat saklı analiz (özet tutmuyor): kural analizine düşülür, sonuç değişmez.
  const stale = new Map([...stored].map(([k, v]) => [k, { ...v, contentHash: "x", data: { ...v.data, requirements: [] } }]));
  assert.deepEqual(scoreJobs(p, js, NOW, stale), direct);
  // textOnlyCtx yalnız BM25 içindir: istek yok.
  assert.equal(textOnlyCtx(js[0], NOW).reqs.length, 0);
  assert.ok(requirementLines(p, js[0], undefined, NOW).length >= 6);
});
