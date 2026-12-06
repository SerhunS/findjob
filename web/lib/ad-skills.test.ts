import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { extractSkills } from "./ad-skills";
import { buildProfileCtx, prepareJob, type FactRow } from "./score";
import { splitSegments } from "./score-parse";
import { findSkills, isConcept, SKILLS, skillName } from "./skills";

type Ad = { id: string; title: string; description: string; source: string };
const ads: Ad[] = JSON.parse(readFileSync(new URL("./fixtures/real-jobs-g1.json", import.meta.url), "utf8"));
const ad = (id: string) => ads.find((a) => a.id === id)!;
const names = (ids: number[]) => ids.map(skillName).sort();
const ex = (description: string, title = "Engineer", source?: string) => {
  const r = extractSkills(title, splitSegments(description), source);
  return { req: names(r.required), pref: names(r.preferred) };
};

test("gerçek ilan 1 (Tunca Yazılım Stajyeri): Cybersecurity/Code Review/Data Visualization yok; görevlerdeki teknolojiler tercih", () => {
  const a = ad("tunca-yazilim-stajyeri");
  const r = ex(a.description, a.title, a.source);
  assert.deepEqual(r.req, []);
  assert.deepEqual(r.pref, ["Android", "JavaScript", "SQL", "iOS"]);
  const c = prepareJob({ title: a.title, description: a.description, fields: [], seniority: "intern", remote: null });
  for (const n of ["Cybersecurity", "Code Review", "Data Visualization", "Mobile Development", "Software Testing"]) assert.ok(![...c.required, ...c.preferred].map(skillName).includes(n), n);
});

test("gerçek ilan 2 (Notion stajyer): şirket tanıtımı ve soft madde beceri üretmez; yalnız React ve TypeScript gerekli", () => {
  const a = ad("8c3e70cd-2e1e-48d8-a68a-b759fedd2561");
  const r = ex(a.description, a.title, a.source);
  assert.deepEqual(r.req, ["React", "TypeScript"]);
  assert.deepEqual(r.pref, []);
  for (const n of ["Artificial Intelligence", "LLM", "Vector Database", "RTOS", "Machine Learning"]) assert.ok(![...r.req, ...r.pref].includes(n), n);
});

test("bölüm kuralı: nitelik -> gerekli, tercih -> tercih, görev -> yalnız somut teknoloji (tercih), hakkımızda/yan hak/hukuki -> yok", () => {
  const r = ex(
    "About us\nWe love Kubernetes and Terraform.\nResponsibilities:\n- Build services in Go, Python, SQL.\n- Improve cybersecurity and code review practices.\nRequirements:\n- Experience with Docker\nNice to have:\n- Kafka\nBenefits:\n- Free AWS credits\nEqual Opportunity\nWe use Jenkins.",
  );
  assert.deepEqual(r.req, ["Docker"]);
  assert.deepEqual(r.pref, ["Go", "Kafka", "Python", "SQL"]);
});

test("kavram: nitelik cümlesinde açık istekse sayılır, görevde ve ilgi/heves ya da eğitim bölümü cümlesinde sayılmaz", () => {
  assert.deepEqual(ex("Requirements:\n- Machine learning experience\n- Cybersecurity bilgisi").req, ["Cybersecurity", "Machine Learning"]);
  assert.deepEqual(ex("Responsibilities:\n- Take part in code review and machine learning projects").pref, []);
  assert.deepEqual(ex("Requirements:\n- AI enthusiast: you are interested in learning about LLMs and ML").req, []);
  assert.deepEqual(ex("Aranan Nitelikler\nGıda Mühendisliği bölümünden mezun\nGıda güvenliği konusunda bilgi sahibi").req, ["Food Engineering"]);
  assert.deepEqual(ex("Aranan Nitelikler\nMalzeme ve Metalürji Mühendisliği bölümünden lisans mezunu").req, []);
});

test("tercih bölümünde kavram tercih; teknoloji tercih; gerekli olan tercihten düşer", () => {
  const r = ex("Requirements:\n- Python\nNice to have:\n- Python\n- Docker\n- Experience with test automation");
  assert.deepEqual(r.req, ["Python"]);
  assert.deepEqual(r.pref, ["Docker", "Test Automation"]);
});

test("başlık: başlıktaki beceri (kavram dahil) gereklidir; başlıksız ilan metni gerekli sayılır", () => {
  assert.deepEqual(ex("We use Python and Kafka daily.", "DevSecOps Engineer").req, ["DevSecOps", "Kafka", "Python"]);
});

test("uyum cümlesi (Tunca) ve firma tanıtımındaki müşteri adları beceri sayılmaz", () => {
  assert.deepEqual(ex("Requirements:\n- Bilgi güvenliği ilkelerine uygun hareket etmek\n- Python").req, ["Python"]);
  assert.deepEqual(ex("Responsibilities:\n- We have notable customers like Shopify and Snowflake.\n- Deploy to AWS").pref, ["AWS"]);
});

test("ATS kaynağındaki firmanın kendi adı beceri sayılmaz (greenhouse:datadog -> Datadog)", () => {
  assert.deepEqual(ex("Requirements:\n- Datadog values people. Experience with Datadog and Grafana", "SRE", "greenhouse:datadog").req, ["Grafana", "SRE"]);
  assert.deepEqual(ex("Requirements:\n- Experience with Datadog", "SRE", "kariyer.net").req, ["Datadog", "SRE"]);
});

test("sözlük: kavram/teknoloji ayrımı", () => {
  const kind = (n: string) => isConcept(SKILLS.findIndex((t) => t.name === n)) ? "concept" : "tech";
  for (const n of ["Code Review", "Cybersecurity", "Artificial Intelligence", "Machine Learning", "Data Visualization", "Software Testing", "Project Management"]) assert.equal(kind(n), "concept", n);
  for (const n of ["Python", "React", "Docker", "SQL", "Android", "iOS", "Kubernetes", "AutoCAD", "SAP"]) assert.equal(kind(n), "tech", n);
});

const found = (s: string, loose = false) => findSkills(s, { loose }).map(skillName);

test("sözlük denetimi: RTOS 'real-time' ile, Vector Database 'embeddings' ile, Data Visualization 'raporlama' ile eşleşmez", () => {
  assert.deepEqual(found("real-time systems and embeddings"), []);
  assert.deepEqual(found("raporlama ve takip, reporting"), []);
  assert.deepEqual(found("FreeRTOS ve Zephyr"), ["RTOS"]);
  assert.deepEqual(found("pgvector"), ["Vector Database"]);
});

test("sözlük denetimi: ≤3 harfli kısaltma yalnız BÜYÜK harfle (ML/AI/POS/SAN), sıradan sözcük değil", () => {
  assert.deepEqual(found("We sip coffee in the san francisco office; ml, ai and pos are words"), []);
  assert.deepEqual(found("ML and AI, SIP, POS"), ["Machine Learning", "Artificial Intelligence", "POS Systems"]);
  assert.deepEqual(found("html css sql"), ["HTML", "CSS", "SQL"]); // html içindeki 'ml' sayılmaz; css/sql küçük de olur
  assert.deepEqual(found("ml, ai", true), ["Machine Learning", "Artificial Intelligence"]); // beceri listesi öğesi: küçük harf serbest
  assert.deepEqual(found("iOS and Android"), ["iOS", "Android"]);
});

test("sözlük denetimi: sıradan sözcükle çakışan adlar büyük harfle yazılmalı (Spark, Chef, Swift, Unity, Ruby)", () => {
  assert.deepEqual(found("a spark of unity, a chef and a swift reply"), []);
  assert.deepEqual(found("Spark and Kafka"), ["Spark", "Kafka"]);
  assert.deepEqual(found("Unity of the team"), []);
  assert.deepEqual(found("Unity 3D developer"), ["Unity"]);
});

test("sözlük denetimi: 'Go' yalnız dil bağlamında", () => {
  assert.deepEqual(found("Experience with Java, Python or Go"), ["Java", "Python", "Go"]);
  assert.deepEqual(found("developer tooling in Go."), ["Go"]);
  assert.deepEqual(found("Go to market strategy; Go-to-market; Go live; let's Go ahead"), []);
});

test("sözlük denetimi: genel sözcük takma adları kaldırıldı (storage, container, static analysis, optimization, view)", () => {
  assert.deepEqual(found("storage, container scanning, static analysis, optimization, database view, index"), []);
});

// ---- Kullanıcı tarafı: sıkı eşleşme ----
const P = { seniority: ["intern"], fields: ["backend"], remoteOk: true, languages: [] };
const skillsOf = (facts: FactRow[]) => names([...buildProfileCtx(P, facts).skills]);

test("kullanıcı: beceri kaydı öğeleri ve proje/deneyim teknoloji listesi 'var'; küçük harf kısaltma serbest", () => {
  assert.deepEqual(skillsOf([{ kind: "skill", data: { category: "Araçlar", items: ["Docker", "ml"] } }, { kind: "project", data: { name: "X", tech: ["React", "pgvector"] } }]), ["Docker", "Machine Learning", "React", "Vector Database"]);
});

test("kullanıcı: deneyim/proje/sertifika metninde birebir terim ya da eşanlamlısı 'var'", () => {
  const s = skillsOf([
    { kind: "experience", data: { title: "Junior Backend Developer", bullets: ["Python ile API geliştirdim", "k8s kümesinde çalıştım", "veri görselleştirme panoları hazırladım"] } },
    { kind: "certificate", data: { name: "AWS Cloud Practitioner" } },
  ]);
  assert.deepEqual(s, ["API", "AWS Certification", "Data Visualization", "Kubernetes", "Python"]);
});

test("kullanıcı: yakın/ilgili sözcükten çıkarım yok (raporlama, pandas, React, özet, eğitim, grup adı)", () => {
  const s = skillsOf([
    { kind: "experience", data: { title: "Stajyer", bullets: ["Haftalık raporlama yaptım", "Pandas ile veri temizledim", "React arayüzü yazdım", "Analitik düşünme"] } },
    { kind: "summary", data: { text: "Data visualization ve cybersecurity meraklısı, code review sever" } },
    { kind: "education", data: { school: "MCBU", degree: "Bilgisayar Mühendisliği", note: "Machine learning dersi" } },
    { kind: "skill", data: { category: "Data Visualization", items: [] } },
  ]);
  assert.deepEqual(s, ["Pandas", "React"]);
  assert.ok(!s.includes("Data Visualization") && !s.includes("JavaScript") && !s.includes("Data Analysis") && !s.includes("Cybersecurity"));
});

test("kullanıcı: deneyim metninde küçük harf 'ml'/'ai' kısaltması sayılmaz (kelime değil kısaltma BÜYÜK yazılır)", () => {
  assert.deepEqual(skillsOf([{ kind: "experience", data: { title: "Stajyer", bullets: ["ml modelleri denedim, ai araçları kullandım"] } }]), []);
  assert.deepEqual(skillsOf([{ kind: "experience", data: { title: "Stajyer", bullets: ["ML modelleri denedim"] } }]), ["Machine Learning"]);
});
