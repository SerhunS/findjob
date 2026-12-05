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
  assert.deepEqual(ex[0], { company: "Örnek Yazılım A.Ş.", title: "Teknik Destek Uzmanı", start: "2024-06", end: "2024-09", bullets: ["Müşteri taleplerini CRM üzerinden çözdü", "Sipariş sistemi hatalarını inceledi"] });
  assert.deepEqual(ex[1], { company: "Deneme Teknoloji", title: "Stajyer", start: "2023-06", end: "2023-08", bullets: ["Test senaryoları yazdı"] });
  assert.deepEqual(of(d, "education"), [{ school: "Örnek Üniversitesi", degree: "Bilgisayar Mühendisliği, Lisans", start: "2020-01", end: "", note: "GANO: 3,10/4,00" }]);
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
  assert.deepEqual(ex[0], { company: "Example Corp", title: "Senior Support Engineer", start: "2021-01", end: "", bullets: ["Led a team of four", "Wrote runbooks for the on-call rotation"] });
  assert.deepEqual(ex[1], { company: "Other Co", title: "Support Analyst", start: "2018-01", end: "2020-12", bullets: [] });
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
