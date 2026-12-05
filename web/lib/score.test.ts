import assert from "node:assert/strict";
import { test } from "node:test";
import { fmtScore, hasTerm, scoreFirm, scoreJob, skillTerms, textLang, type ScoreJob, type ScoreProfile } from "./score";

const me: ScoreProfile = { seniority: ["junior"], fields: ["backend"], remoteOk: true, languages: [], skills: [] };
const job = (o: Partial<ScoreJob> = {}): ScoreJob => ({ title: "Backend Developer", description: "", fields: ["backend"], seniority: "junior", remote: false, ...o });

test("alan + seviye tam eşleşme: 6 puan, nedenler listelenir", () => {
  const s = scoreJob(me, job());
  assert.equal(s.score, 6);
  assert.deepEqual(s.reasons, ["Backend ✓", "Junior ✓"]);
});

test("alan eşleşmezse 0, ilgili alan yarım (2)", () => {
  assert.equal(scoreJob(me, job({ fields: ["game"] })).parts.field, 0);
  const r = scoreJob(me, job({ fields: ["fullstack"] }));
  assert.equal(r.parts.field, 2);
  assert.match(r.reasons[0], /ilgili alan/);
});

test("birden çok alandan biri yeter", () => {
  assert.equal(scoreJob(me, job({ fields: ["fullstack", "backend"] })).parts.field, 4);
});

test("all_engineering: alanı olan ve mühendislik unvanlı ilan tam puan; alansız teknik olmayan 0", () => {
  const p = { ...me, fields: ["all_engineering"], seniority: ["intern"] };
  assert.equal(scoreJob(p, job({ fields: ["frontend"], seniority: "intern" })).parts.field, 4);
  assert.equal(scoreJob(p, job({ title: "Makine Mühendisliği Stajı", fields: [], seniority: "intern" })).parts.field, 4);
  assert.equal(scoreJob(p, job({ title: "Satış Danışmanı", fields: [], seniority: "intern" })).parts.field, 0);
});

test("seviye: tam 2, bitişik 1, uzak 0", () => {
  assert.equal(scoreJob(me, job({ seniority: "junior" })).parts.seniority, 2);
  assert.equal(scoreJob(me, job({ seniority: "mid" })).parts.seniority, 1);
  assert.equal(scoreJob(me, job({ seniority: "new_grad" })).parts.seniority, 1);
  assert.equal(scoreJob(me, job({ seniority: "senior" })).parts.seniority, 0);
  assert.equal(scoreJob(me, job({ seniority: "intern" })).parts.seniority, 0);
});

test("seviye belirsiz: 1 puan ve neden", () => {
  const s = scoreJob(me, job({ seniority: "unknown" }));
  assert.equal(s.parts.seniority, 1);
  assert.ok(s.reasons.includes("Seviye belirsiz"));
});

test("çok seviyeli profilde en yakın seviye sayılır", () => {
  const p = { ...me, seniority: ["intern", "senior"] };
  assert.equal(scoreJob(p, job({ seniority: "new_grad" })).parts.seniority, 1);
  assert.equal(scoreJob(p, job({ seniority: "mid" })).parts.seniority, 1);
  assert.equal(scoreJob(p, job({ seniority: "junior" })).parts.seniority, 0);
});

test("beceri: pay 5 ile sınırlı paydaya bölünür, 3'e ölçeklenir", () => {
  const p = { ...me, skills: ["Python", "Docker", "Go", "Kafka", "Redis"] };
  const d = "We use Python and Docker daily.";
  const s = scoreJob(p, job({ description: d }));
  assert.equal(s.parts.skills, 1.2); // 2/5 * 3
  assert.ok(s.reasons.includes("2 beceri eşleşti: Python, Docker"));
});

test("beceri: uzun listede payda 5'te kalır; hepsi eşleşirse 3", () => {
  const skills = Array.from({ length: 20 }, (_, i) => `tool${i}`);
  const p = { ...me, skills };
  const d = "tool0 tool1 tool2 tool3 tool4";
  assert.equal(scoreJob(p, job({ description: d })).parts.skills, 3);
});

test("beceri: dörtten fazla eşleşmede '…' eklenir", () => {
  const p = { ...me, skills: ["a1x", "b2x", "c3x", "d4x"] };
  const s = scoreJob(p, job({ description: "a1x b2x c3x d4x" }));
  assert.ok(s.reasons.some((r) => r === "4 beceri eşleşti: a1x, b2x, c3x…"));
});

test("beceri: Türkçe terimler büyük/küçük harf ve aksandan bağımsız (Ağ yönetimi)", () => {
  const p = { ...me, skills: ["Ağ yönetimi"] };
  const s = scoreJob(p, job({ title: "Sistem Uzmanı", description: "AĞ YÖNETİMİ deneyimi aranır." }));
  assert.equal(s.parts.skills, 3);
  assert.ok(s.reasons.includes("1 beceri eşleşti: Ağ yönetimi"));
});

test("beceri: yalnız tam sözcük; 'go' good'da, 'java' javascript'te eşleşmez", () => {
  assert.equal(hasTerm(" good javascript ", "Go"), false);
  assert.equal(hasTerm(" javascript ", "Java"), false);
  assert.equal(hasTerm(" we use go and java ", "Go"), true);
});

test("beceri: c++, c# ve node.js gibi terimler eşleşir", () => {
  assert.equal(hasTerm(` ${"Deneyim: C++, C# ve Node.js".toLowerCase().replace(/[,:]/g, " ")} `, "C++"), true);
  const s = scoreJob({ ...me, skills: ["C#", "Node.js"] }, job({ description: "C# ve Node.js bilgisi." }));
  assert.equal(s.parts.skills, 3 * (2 / 2));
});

test("beceri: kopya ve boş terimler tek sayılır; beceri yoksa 0", () => {
  const p = { ...me, skills: ["Python", "python", " ", ""] };
  assert.equal(scoreJob(p, job({ description: "python" })).parts.skills, 3);
  assert.equal(scoreJob(me, job({ description: "python" })).parts.skills, 0);
});

test("beceri başlıkta da aranır", () => {
  assert.equal(scoreJob({ ...me, skills: ["Docker"] }, job({ title: "Docker Engineer", description: null })).parts.skills, 3);
});

test("uzaktan: profil uzaktan istiyor ve ilan uzaktan ise +0,5", () => {
  const s = scoreJob(me, job({ remote: true }));
  assert.equal(s.parts.extra, 0.5);
  assert.ok(s.reasons.includes("Uzaktan ✓"));
  assert.equal(scoreJob({ ...me, remoteOk: false }, job({ remote: true })).parts.extra, 0);
  assert.equal(scoreJob(me, job({ remote: null })).parts.extra, 0);
});

test("dil: profilde dil yoksa Türkçe/İngilizce ilan +0,5; profilde Almanca varsa İngilizce ilan puan almaz", () => {
  const en = job({ description: "We are looking for a developer with experience in the team and our skills." });
  assert.equal(scoreJob(me, en).parts.extra, 0.5);
  assert.equal(scoreJob({ ...me, languages: ["Almanca"] }, en).parts.extra, 0);
  assert.equal(scoreJob({ ...me, languages: ["İngilizce"] }, en).parts.extra, 0.5);
  const tr = job({ description: "Ekibimize deneyim sahibi bir geliştirici arıyoruz ve tercihen Docker bilgisi." });
  assert.equal(scoreJob({ ...me, languages: ["Türkçe"] }, tr).parts.extra, 0.5);
  assert.equal(scoreJob({ ...me, languages: ["İngilizce"] }, tr).parts.extra, 0);
});

test("metin dili: kısa/belirsiz metin null", () => {
  assert.equal(textLang(""), null);
  assert.equal(textLang("Backend Developer"), null);
  assert.equal(textLang("Bu pozisyon için deneyim ve tercihen Docker"), "tr");
});

test("üst sınır 10 ve tek ondalığa yuvarlanır", () => {
  const p: ScoreProfile = { ...me, remoteOk: true, skills: ["a1x", "b2x", "c3x"] };
  const s = scoreJob(p, job({ remote: true, description: "a1x b2x c3x. We are the team with experience and our skills." }));
  assert.equal(s.score, 10);
  const odd = scoreJob({ ...me, skills: ["a1x", "b2x", "c3x"] }, job({ description: "a1x" }));
  assert.equal(odd.score, 7); // 4 + 2 + 1
  const frac = scoreJob({ ...me, skills: ["a1x", "b2x", "c3x"] }, job({ seniority: "mid", description: "a1x b2x" })); // 4+1+2
  assert.equal(frac.score, 7);
  const r = scoreJob({ ...me, skills: ["a1x", "b2x", "c3x"] }, job({ seniority: "mid", description: "a1x" }));
  assert.equal(r.score, 6);
});

test("hiçbir şey eşleşmeyen ilan 0", () => {
  assert.equal(scoreJob(me, job({ fields: ["game"], seniority: "senior" })).score, 0);
});

test("skillTerms: beceri kayıtları + deneyim/proje metnindeki teknolojiler, tekil", () => {
  const t = skillTerms([
    { kind: "skill", data: { category: "Diller", items: ["Python", "Ağ yönetimi"] } },
    { kind: "experience", data: { title: "Stajyer", bullets: ["Docker ile servis çalıştırdım", "python scriptleri"] } },
    { kind: "project", data: { name: "Bot", description: "Node.js ve PostgreSQL kullanır" } },
    { kind: "education", data: { school: "MCBU docker" } },
  ]);
  assert.deepEqual([...t].sort(), ["Ağ yönetimi", "Python", "docker", "node.js", "postgresql"].sort());
});

test("skillTerms: bozuk veri çökmez", () => {
  assert.deepEqual(skillTerms([{ kind: "skill", data: null }, { kind: "experience", data: { bullets: 5 } }]), []);
});

test("firma: en iyi ilan + doğrulandıysa 0,5, üst sınır 10", () => {
  const jobs = [{ id: "a", ...job({ fields: ["game"] }) }, { id: "b", ...job() }];
  const f = scoreFirm(me, jobs, { verified: true, name: "Acme" })!;
  assert.equal(f.bestJobId, "b");
  assert.equal(f.score, 6.5);
  assert.ok(f.reasons.includes("Doğrulandı ✓"));
  assert.equal(scoreFirm(me, jobs, { verified: false, name: "Acme" })!.score, 6);
  const full = { ...me, skills: ["a1x"] };
  assert.equal(scoreFirm(full, [{ id: "c", ...job({ remote: true, description: "a1x the team with experience and our skills" }) }], { verified: true, name: "X" })!.score, 10);
});

test("firma: ilansız firma ad/kanıttan alan ve beceri alır; eşleşme yoksa null", () => {
  const mobile = { ...me, fields: ["mobile"] };
  const f = scoreFirm(mobile, [], { verified: false, name: "Fidan Mobil", evidence: null })!;
  assert.equal(f.score, 4);
  assert.equal(scoreFirm(me, [], { verified: false, name: "Boş Havuz Ltd" }), null);
  const sk = scoreFirm({ ...me, skills: ["Docker"] }, [], { verified: true, name: "Boş Havuz Ltd", evidence: "docker.example" });
  assert.equal(sk, null); // "docker.example" tek sözcük değil: noktalı alan adı eşleşmez
  assert.equal(scoreFirm({ ...me, skills: ["Docker"] }, [], { verified: true, name: "Boş Havuz Ltd", evidence: "Docker uzmanı https docker" })!.score, 3.5);
});

test("fmtScore Türkçe ondalık", () => {
  assert.equal(fmtScore(8.5), "8,5");
  assert.equal(fmtScore(8), "8");
});
