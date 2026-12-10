import assert from "node:assert/strict";
import { test } from "node:test";
import { buildCvDoc } from "./cv-doc";
import { breakdown, movedText, movedUp, relevance, signed, tailorOrder, validateBullet, validateHeadline, validateSummary, type IdFact } from "./cv-tailor";
import { cvAsFacts, scoreCvDoc } from "./cv-score";
import { applyTextScores, buildProfileCtx, prepareJob, scoreJob, type JobCtx } from "./score";
import { findSkills } from "./skills";

const NOW = new Date("2026-03-15T12:00:00Z");
const ids = (...names: string[]) => names.flatMap((n) => findSkills(n, { loose: true }));
const JS = { required: ids("Kafka", "Docker"), preferred: ids("Redis") };

const FACTS: IdFact[] = [
  { id: "s", kind: "summary", data: { text: "Backend developer who builds APIs." } },
  { id: "e1", kind: "experience", data: { company: "Eski AS", title: "Support", start: "2022-01", end: "2023-01", bullets: ["Helped customers"] } },
  { id: "e2", kind: "experience", data: { company: "Yeni AS", title: "Developer", start: "2023-02", end: "", bullets: ["Built services with Docker and Kafka"] } },
  { id: "p1", kind: "project", data: { name: "Blog", tech: ["HTML"], description: "", bullets: [] } },
  { id: "p2", kind: "project", data: { name: "Queue", tech: ["Kafka", "Redis"], description: "", bullets: [] } },
  { id: "p3", kind: "project", data: { name: "Shop", tech: ["Docker"], description: "", bullets: [] } },
  { id: "k1", kind: "skill", data: { category: "Web", items: ["HTML", "CSS"] } },
  { id: "k2", kind: "skill", data: { category: "Ops", items: ["Docker"] } },
  { id: "ed", kind: "education", data: { school: "MCBU", degree: "BSc" } },
];

test("relevance: gerekli ×2 + tercih ×1; beceri listesi gevşek, serbest metin sıkı", () => {
  assert.equal(relevance("project", FACTS[4].data, JS), 2 + 1); // Kafka (gerekli) + Redis (tercih)
  assert.equal(relevance("project", FACTS[5].data, JS), 2);
  assert.equal(relevance("project", FACTS[3].data, JS), 0);
  assert.equal(relevance("experience", FACTS[2].data, JS), 4); // Docker + Kafka maddede
  assert.equal(relevance("education", FACTS[8].data, JS), 0);
});

test("tailorOrder: bölüm içinde en ilgili önce, eşitlikte kullanıcının sırası; eğitim ve özet yerinde; hiçbir kayıt düşmez", () => {
  const o = tailorOrder(FACTS, JS);
  assert.equal(o.length, FACTS.length);
  assert.deepEqual([...o].sort(), FACTS.map((f) => f.id).sort());
  const of = (kind: string) => o.filter((id) => FACTS.find((f) => f.id === id)!.kind === kind);
  assert.deepEqual(of("project"), ["p2", "p3", "p1"]);
  assert.deepEqual(of("experience"), ["e2", "e1"]);
  assert.deepEqual(of("skill"), ["k2", "k1"]);
  assert.equal(o.indexOf("s"), 0);
  assert.equal(o.indexOf("ed"), FACTS.length - 1);
  // İlgi hepsinde 0 ise sıra aynen kalır.
  assert.deepEqual(tailorOrder(FACTS, { required: [], preferred: [] }), FACTS.map((f) => f.id));
});

test("movedUp: yalnız yukarı çıkanlar, bölüm adıyla", () => {
  const before = buildCvDoc({ name: "A", facts: FACTS, field: "all_engineering" });
  const after = buildCvDoc({ name: "A", facts: FACTS, field: "all_engineering" }, { itemOrder: tailorOrder(FACTS, JS) });
  const m = movedUp(before, after);
  assert.deepEqual(m.map((x) => x.key).sort(), ["Ops", "Queue", "Shop", "Yeni AS"].sort());
  assert.equal(movedText(m), "1 deneyim, 2 proje, 1 beceri grubu");
  assert.deepEqual(movedUp(before, before), []);
});

const KNOWN = { facts: FACTS, original: "Backend developer who builds APIs." };
test("validateSummary: gerçeklerdeki bilgiyle yazılmış özet geçer", () => {
  assert.equal(validateSummary("Backend developer with hands-on Docker and Kafka experience at Yeni AS.", KNOWN), "Backend developer with hands-on Docker and Kafka experience at Yeni AS.");
});

test("validateSummary: uydurma beceri, şirket, okul, sayı ve fazla uzunluk reddedilir", () => {
  assert.equal(validateSummary("Backend developer experienced with Kubernetes.", KNOWN), null); // gerçeklerde olmayan beceri
  assert.equal(validateSummary("Backend developer who worked at Google on APIs.", KNOWN), null); // gerçeklerde olmayan şirket
  assert.equal(validateSummary("Backend developer, graduate of Harvard.", KNOWN), null);
  assert.equal(validateSummary("Backend developer with 7 years of Docker experience.", KNOWN), null); // gerçeklerde olmayan sayı
  assert.equal(validateSummary("x".repeat(601), KNOWN), null);
  assert.equal(validateSummary("   ", KNOWN), null);
});

test("validateBullet/validateHeadline: kaynağa dayalı yeniden yazım geçer, uydurma ve kaynak dışı sözcük yığını reddedilir", () => {
  const source = "Built services with Docker and Kafka for Yeni AS. Handled 40 requests";
  const orig = "Built services with Docker and Kafka";
  assert.equal(validateBullet("Built Docker and Kafka services for Yeni AS", { orig, source }), "Built Docker and Kafka services for Yeni AS");
  assert.equal(validateBullet(orig, { orig, source }), orig); // aynısı geçer
  assert.equal(validateBullet("Built services with Docker, Kafka and Redis", { orig, source }), null); // Redis yok
  assert.equal(validateBullet("Built services with Docker and Kafka handling 400 requests", { orig, source }), null); // 400 yok
  assert.equal(validateBullet("Built services with Docker and Kafka for Mavi AS", { orig, source }), null); // özel ad yok
  assert.equal(validateBullet("Directed marketing teams across several continents", { orig, source }), null); // sözcüklerin %70'i yok
  assert.equal(validateHeadline("Backend Developer | Docker", { facts: FACTS, original: "Backend Developer" }), "Backend Developer | Docker");
  assert.equal(validateHeadline("Backend Developer | Kubernetes", { facts: FACTS, original: "Backend Developer" }), null);
  assert.equal(validateHeadline("x".repeat(100), { facts: FACTS, original: "" }), null);
});

test("breakdown: satır puanları aşama farklarıdır ve toplamı son − ilk; uygulanmayan aşama satır üretmez", () => {
  const st = { before: 54, skills: 63, order: 63, summary: 71, bullets: 74 };
  const l = breakdown(st, { skills: 3, moved: "2 proje", summary: true, bullets: true });
  assert.deepEqual(l.map((x) => x.points), [9, 0, 8, 3]);
  assert.equal(l.reduce((a, x) => a + x.points, 0), st.bullets - st.before);
  assert.match(l[0].text, /3 beceri eklendi/);
  assert.match(l[1].text, /2 proje öne alındı/);
  assert.match(l[2].text, /özet/);
  assert.equal(l[3].text, "maddeler ilana göre uyarlandı");
  assert.deepEqual(breakdown({ before: 50, skills: 50, order: 50, summary: 50, bullets: 50 }, { skills: 0, moved: "", summary: false, bullets: false }), []);
  assert.deepEqual(breakdown({ before: 50, skills: 50, order: 50, summary: 47, bullets: 47 }, { skills: 0, moved: "", summary: true, bullets: false }).map((x) => x.points), [-3]);
  assert.equal(signed(17), "+17");
  assert.equal(signed(-3), "−3");
  assert.equal(signed(0), "+0");
});

// ---- CvDoc puanı ----
const AD = "Backend Developer\nAranan Nitelikler:\n- Docker ve Kafka deneyimi\n- Python bilgisi\nTercih Sebebi:\n- Redis bilgisi";
const job = prepareJob({ id: "j", title: "Backend Developer", description: AD, fields: ["backend"], seniority: "junior", remote: false, firstSeenAt: NOW, source: "kariyer" }, NOW);
const other = prepareJob({ id: "o", title: "Frontend Developer", description: "React ve CSS", fields: ["frontend"], seniority: "junior", remote: false, firstSeenAt: NOW, source: "kariyer" }, NOW);
const set: JobCtx[] = [job, other];
const input = { seniority: ["junior"], fields: ["backend"], remoteOk: true, languages: [] };
const FF = [
  { kind: "summary", data: { text: "Backend developer who builds APIs." } },
  { kind: "skill", data: { category: "Araçlar", items: ["Docker", "Python"] } },
  { kind: "experience", data: { company: "X", title: "Junior Backend Developer", start: "2025-01", end: "", bullets: ["Python ile API"] } },
];

test("scoreCvDoc: genel CV puanı gerçeklerden kurulan eşleşme puanıyla aynı", () => {
  const p = buildProfileCtx(input, FF, undefined, NOW);
  applyTextScores(p, set);
  const direct = scoreJob(p, job)!;
  const cv = buildCvDoc({ name: "A", facts: FF, field: "backend" });
  const viaCv = scoreCvDoc(p, cv, job, set)!;
  assert.equal(viaCv.total0to100, direct.total0to100);
  assert.deepEqual(viaCv.matched, direct.matched);
  assert.ok(cvAsFacts(cv).some((f) => f.kind === "skill"));
});

test("scoreCvDoc: eklenen beceri Beceri bileşenini, yeni özet Metin bileşenini artırır; sıralama puanı değiştirmez", () => {
  const p = buildProfileCtx(input, FF, undefined, NOW);
  const base = buildCvDoc({ name: "A", facts: FF, field: "backend" });
  const s0 = scoreCvDoc(p, base, job, set)!;
  const plusSkill = scoreCvDoc(p, { ...base, skills: [...base.skills, { category: "", items: "Kafka, Redis" }] }, job, set)!;
  assert.ok(plusSkill.components.skills > s0.components.skills);
  assert.ok(plusSkill.total0to100 > s0.total0to100);
  assert.deepEqual(plusSkill.matched.required.sort(), ["Docker", "Kafka", "Python"].sort());
  const plusSummary = scoreCvDoc(p, { ...base, summary: "Backend developer with Docker, Kafka and Python experience building Redis backed APIs." }, job, set)!;
  assert.ok(plusSummary.components.text > s0.components.text);
  assert.equal(plusSummary.components.skills, s0.components.skills); // özet beceri sayılmaz
  const reversed = scoreCvDoc(p, { ...base, skills: [...base.skills].reverse(), experience: [...base.experience].reverse() }, job, set)!;
  assert.equal(reversed.total0to100, s0.total0to100);
});

test("rol şişirme: kaynakta olmayan liderlik/yönetim iddiası reddedilir", async () => {
  const { roleInflated, validateBullet } = await import("./cv-tailor");
  const src = "Worked on the backend of a school project with Node.js in a team of 3";
  assert.equal(roleInflated("Led a team of 3 building the Node.js backend", src), true);
  assert.equal(roleInflated("Managed the backend of a school project", src), true);
  assert.equal(roleInflated("Ekibe liderlik ettim", src), true);
  assert.equal(roleInflated("Built the Node.js backend in a team of 3", src), false);
  assert.equal(roleInflated("Led the API redesign", "Lead developer of the API redesign"), false);
  assert.equal(roleInflated("Leading the migration", "Led the migration to PostgreSQL"), false);
  assert.equal(validateBullet("Led a 3-person team building the Node.js backend", { orig: src, source: src }), null);
  assert.equal(validateBullet("Built the Node.js backend of a school project in a team of 3", { orig: src, source: src }), "Built the Node.js backend of a school project in a team of 3");
});
