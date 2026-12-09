import assert from "node:assert/strict";
import { test } from "node:test";
import { extractCvRules, factKey, type Draft } from "./cv-extract";
import { parseFact } from "./facts";

const of = (d: Draft[], kind: string) => d.filter((x) => x.kind === kind).map((x) => x.data);

const TR = `AYŞE ÖRNEK
ornek@example.com | linkedin.com/in/ayse-ornek | https://github.com/ayseornek

ÖZET
Bilgisayar mühendisliği öğrencisi; web servisleri ve test otomasyonu ile ilgileniyor.

İŞ DENEYİMİ
Teknik Destek Uzmanı | Örnek Yazılım A.Ş. | Haz 2024 – Eyl 2024
• Müşteri taleplerini CRM üzerinden çözdü
• Sipariş sistemi hatalarını inceledi
Stajyer, Deneme Teknoloji (06/2023 - 08/2023)
- Test senaryoları yazdı

EĞİTİM
Örnek Üniversitesi
Bilgisayar Mühendisliği, Lisans
2020–Halen
GANO: 3,10/4,00

PROJELER
Sipariş Takip - Restoran siparişlerini izleyen küçük web uygulaması https://github.com/ayseornek/siparis
• Next.js ve PostgreSQL kullanıldı

YETENEKLER
Programlama: Python, Java, SQL
Araçlar: Git, Docker (temel)

SERTİFİKALAR
Ağ Temelleri - Örnek Akademi (Mart 2023)

DİLLER
Türkçe – Ana dil, İngilizce (B2)
`;

const EN = `John Sample
www.example.org/~js

PROFILE
Support engineer with five years of experience in SaaS.

WORK EXPERIENCE
Example Corp
Senior Support Engineer
01/2021 - Present
 - Led a team of four
 - Wrote runbooks
   for the on-call rotation
Other Co
Support Analyst
2018 - 2020

EDUCATION
BSc Computer Science - Sample University, 2014 - 2018

TECHNICAL SKILLS
Python, SQL, Bash

CERTIFICATIONS
Cloud Practitioner - Cloud Vendor (2022)

LANGUAGES
English: Native; German (A2)

REFERENCES
Available on request
`;

const MESSY = `   Kişi   Adı
Hakkımda:
kısa

Experience:
Developer  –  Foo Ltd.   Ocak 2019 – 12/2020
Çok güzel bir iş yaptım. 
Bar Inc — QA Tester (2021 - present)
Hobiler
Satranç, yüzme
Education
Lise Anadolu High School
`;

test("Türkçe CV: bölümler ve tarihler", () => {
  const d = extractCvRules(TR);
  assert.deepEqual(of(d, "summary")[0].text, "Bilgisayar mühendisliği öğrencisi; web servisleri ve test otomasyonu ile ilgileniyor.");
  const ex = of(d, "experience");
  assert.equal(ex.length, 2);
  assert.deepEqual(ex[0], { company: "Örnek Yazılım A.Ş.", location: "", title: "Teknik Destek Uzmanı", start: "2024-06", end: "2024-09", bullets: ["Müşteri taleplerini CRM üzerinden çözdü", "Sipariş sistemi hatalarını inceledi"], tech: [] });
  assert.deepEqual(ex[1], { company: "Deneme Teknoloji", location: "", title: "Stajyer", start: "2023-06", end: "2023-08", bullets: ["Test senaryoları yazdı"], tech: [] });
  assert.deepEqual(of(d, "education"), [{ school: "Örnek Üniversitesi", location: "", degree: "Bilgisayar Mühendisliği, Lisans", start: "2020-01", end: "", gpa: "3,10/4,00", note: "" }]);
  const pr = of(d, "project")[0];
  assert.equal(pr.name, "Sipariş Takip");
  assert.equal(pr.url, "https://github.com/ayseornek/siparis");
  assert.match(String(pr.description), /Next\.js/);
  assert.deepEqual(of(d, "skill").map((s) => s.category), ["Programlama", "Araçlar"]);
  assert.deepEqual(of(d, "skill")[1].items, ["Git", "Docker (temel)"]);
  assert.deepEqual(of(d, "certificate"), [{ name: "Ağ Temelleri", issuer: "Örnek Akademi", date: "2023-03" }]);
  assert.deepEqual(of(d, "language"), [{ name: "Türkçe", level: "Ana dil" }, { name: "İngilizce", level: "B2" }]);
  assert.deepEqual(of(d, "link").map((l) => l.label), ["LinkedIn", "GitHub"]);
  assert.equal(of(d, "link")[0].url, "https://linkedin.com/in/ayse-ornek");
});

test("İngilizce CV: ayrı satırlı başlık, sarkan madde, tarihsiz biçimler", () => {
  const d = extractCvRules(EN);
  assert.match(String(of(d, "summary")[0].text), /^Support engineer/);
  const ex = of(d, "experience");
  assert.equal(ex.length, 2);
  assert.deepEqual(ex[0], { company: "Example Corp", location: "", title: "Senior Support Engineer", start: "2021-01", end: "", bullets: ["Led a team of four", "Wrote runbooks for the on-call rotation"], tech: [] });
  assert.deepEqual(ex[1], { company: "Other Co", location: "", title: "Support Analyst", start: "2018-01", end: "2020-12", bullets: [], tech: [] });
  const ed = of(d, "education")[0];
  assert.equal(ed.school, "Sample University");
  assert.equal(ed.degree, "BSc Computer Science");
  assert.deepEqual(of(d, "skill")[0].items, ["Python", "SQL", "Bash"]);
  assert.deepEqual(of(d, "language"), [{ name: "English", level: "Native" }, { name: "German", level: "A2" }]);
  assert.equal(of(d, "link")[0].url, "https://www.example.org/~js".replace("/~js", "/~js"));
  assert.ok(!JSON.stringify(d).includes("Available on request"), "bilinmeyen bölüm (referanslar) atlanır");
});

test("dağınık CV: eksik alanlar uydurulmaz, tanınmayan bölümler atlanır", () => {
  const d = extractCvRules(MESSY);
  assert.equal(of(d, "summary").length, 0); // 20 karakterden kısa
  const ex = of(d, "experience");
  assert.equal(ex.length, 2);
  assert.equal(ex[0].start, "2019-01");
  assert.equal(ex[0].end, "2020-12");
  assert.equal(ex[0].title, "Developer");
  assert.equal(ex[0].company, "Foo Ltd.");
  assert.deepEqual(ex[0].bullets, ["Çok güzel bir iş yaptım."]);
  assert.deepEqual([ex[1].company, ex[1].title, ex[1].end], ["Bar Inc", "QA Tester", ""]);
  assert.ok(!JSON.stringify(d).includes("Satranç"));
  assert.equal(of(d, "education").length, 1);
});

// PDF'ten gelen düzen sorunları (uydurma veri): satır kırılmaları, "Şirket Şehir, Ülke", proje+teknoloji, "Grup: a, b" becerileri, tekrarlar.
const PDF = `Jane Sample
Izmir, Turkey | jane@example.com

PROFESSIONAL EXPERIENCE
Acme Robotics Izmir, Turkey
Support Engineer Jan 2022 – Present
• Resolved customer tickets across web and phone channels, escalating complex cases
to the platform team and documenting fixes.
• Resolved customer tickets across web and phone channels, escalating complex cases to the platform team and documenting fixes.
• Monitored dashboards and flagged incidents (latency, error rates) before they
grew, and communicated risks proactively.
Globex Consulting Ltd Berlin, Germany
Junior Tester Jun 2020 – Dec 2021
• Wrote regression suites for the billing module.

EDUCATION
Sample University Manisa, Turkey
BSc Computer Engineering Sep 2016 – Jun 2020

PROJECTS
Orbit Tracker React, Node.js, PostgreSQL
• Dashboard for satellite passes with
live updates and alerts.
Pixel Forge – Image Pipeline Python, OpenCV, Docker
Batch image tooling that resizes
and tags photos.

CORE SKILLS
Languages: Python, Java, TypeScript, SQL, Bash,
Go
Testing & QA: Selenium, Postman (API), exploratory
testing, JUnit
`;

test("PDF düzeni: kırık satırlar, konum ayırma, proje/teknoloji, beceri bölümü, tekrarlar", () => {
  const d = extractCvRules(PDF);
  const ex = of(d, "experience");
  assert.equal(ex.length, 2);
  assert.deepEqual([ex[0].company, ex[0].title, ex[0].start, ex[0].end], ["Acme Robotics", "Support Engineer", "2022-01", ""]);
  assert.deepEqual(ex[0].bullets, [
    "Resolved customer tickets across web and phone channels, escalating complex cases to the platform team and documenting fixes.",
    "Monitored dashboards and flagged incidents (latency, error rates) before they grew, and communicated risks proactively.",
  ]);
  assert.deepEqual([ex[1].company, ex[1].title], ["Globex Consulting Ltd", "Junior Tester"]);
  assert.deepEqual(of(d, "education").map((e) => e.school), ["Sample University"]);
  // Konum artık atılmaz: ilgili alana yazılır; iletişim satırı da ayıklanır.
  assert.deepEqual(ex.map((e) => e.location), ["Izmir, Turkey", "Berlin, Germany"]);
  assert.deepEqual(of(d, "education").map((e) => e.location), ["Manisa, Turkey"]);
  assert.deepEqual(of(d, "contact"), [{ headline: "", location: "Izmir, Turkey", phone: "", email: "jane@example.com" }]);
  const pr = of(d, "project");
  assert.deepEqual(pr.map((x) => x.name), ["Orbit Tracker", "Pixel Forge"]);
  assert.match(String(pr[0].description), /^React, Node\.js, PostgreSQL\. Dashboard for satellite passes with live updates and alerts\.$/);
  assert.match(String(pr[1].description), /^Image Pipeline Python, OpenCV, Docker\. Batch/);
  assert.match(String(pr[1].description), /resizes and tags photos/);
  const sk = of(d, "skill");
  assert.deepEqual(sk.map((x) => x.category), ["Languages", "Testing & QA"]);
  assert.deepEqual(sk[0].items, ["Python", "Java", "TypeScript", "SQL", "Bash", "Go"]);
  assert.deepEqual(sk[1].items, ["Selenium", "Postman (API)", "exploratory testing", "JUnit"]);
});

test("boş / anlamsız metin boş döner; taslaklar şemadan geçebilir", () => {
  assert.deepEqual(extractCvRules("merhaba dünya\nbu bir cv değil"), []);
  for (const dr of extractCvRules(TR + EN)) {
    const p = parseFact(dr.kind, Object.fromEntries(Object.entries(dr.data).map(([k, v]) => [k, Array.isArray(v) ? v.join("\n") : v])));
    assert.ok("data" in p, `${dr.kind}: ${"error" in p ? p.error : ""}`);
  }
});

test("factKey: büyük/küçük harf ve boşluk farkı aynı kayıt sayılır", () => {
  const a = factKey("language", { name: "English", level: "B2" });
  assert.equal(a, factKey("language", { name: " english ", level: "b2" }));
  assert.notEqual(a, factKey("language", { name: "English", level: "C1" }));
});

test("iletişim: ad altındaki başlık, konum, telefon ve e-posta ayıklanır; konumsuz/iletişimsiz metinde taslak çıkmaz", () => {
  const d = extractCvRules(`Jane Sample
Computer Engineer
Izmir, Turkey | +90 555 000 11 22 | jane@example.com | linkedin.com/in/jane-sample | github.com/janesample

PROFESSIONAL SUMMARY
Engineer with a focus on reliable backend services and test automation.
`);
  assert.deepEqual(of(d, "contact"), [{ headline: "Computer Engineer", location: "Izmir, Turkey", phone: "+90 555 000 11 22", email: "jane@example.com" }]);
  assert.equal(of(extractCvRules("Jane Sample\nComputer Engineer\n\nPROFESSIONAL SUMMARY\nEngineer with a focus on reliable backend services."), "contact").length, 0);
});

test("konum: şirket adı + 'Şehir, Ülke' ayrılır; tanınmayan ülkede satır olduğu gibi kalır", () => {
  const d = extractCvRules(`EXPERIENCE
Acme Robotics, Izmir, Turkey
Engineer Jan 2022 – Present
• Built things.
Foo Bar, Atlantis
Tester Jan 2020 – Dec 2021
• Tested things.
`);
  const ex = of(d, "experience");
  assert.deepEqual([ex[0].company, ex[0].location], ["Acme Robotics", "Izmir, Turkey"]);
  assert.equal(ex[1].location, "");
});

test("projeler: boş satırsız PDF'te 'Ad | Tarih' ve 'Ad|' satırları yeni proje başlatır; Communities ayrı bölüm", () => {
  const text = [
    "PROJECTS",
    "Alpha Contest | May 2026",
    "We built a drone system for the contest.",
    "Python, Linux",
    "Beta Avoidance Software for UAVs|",
    "September 2025 - June 2026",
    "A reactive route planner was developed.",
    "Gamma App | November 2025",
    "Built a desktop app.",
    "SKILLS",
    "Languages: Turkish (Native), English (Advanced)",
    "COMMUNITIES",
    "AI Community | November 2025 - August 2026",
    "Vice President",
  ].join("\n");
  const d = extractCvRules(text);
  const names = d.filter((x) => x.kind === "project").map((x) => (x.data as { name: string }).name);
  assert.deepEqual(names, ["Alpha Contest", "Beta Avoidance Software for UAVs", "Gamma App"]);
  const items = d.filter((x) => x.kind === "skill").flatMap((x) => (x.data as { items: string[] }).items);
  assert.ok(!items.some((i) => /Vice President|Community/.test(i)));
});
