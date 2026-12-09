import assert from "node:assert/strict";
import { test } from "node:test";
import { bm25Scores, docOf, queryOf } from "./bm25";
import { eduLevels, requiredEducation, requiredLanguages, requiredYears, splitSegments, textLang, userEducationLevel } from "./score-parse";

const kinds = (d: string) => splitSegments(d).map((s) => `${s.kind}:${s.text}`);

test("bölümler: Türkçe başlıklar (Aranan Nitelikler / Tercih Sebebi / İş Tanımı)", () => {
  const k = kinds("İş Tanımı\nAPI geliştirmek\nAranan Nitelikler\n- Python bilgisi\n- Docker\nTercih Sebebi\n- Kafka");
  assert.deepEqual(k, ["other:API geliştirmek", "required:Python bilgisi", "required:Docker", "preferred:Kafka"]);
});

test("bölümler: İngilizce başlıklar ve satır içi 'Requirements: ...'", () => {
  const k = kinds("Responsibilities:\nBuild things\nRequirements: Python and SQL\nNice to have:\n* Go\nBonus: Rust");
  assert.deepEqual(k, ["other:Build things", "required:Python and SQL", "preferred:Go", "preferred:Rust"]);
});

test("bölümler: cümle içi işaret bölümü ezer ('tercihen' tercih, 'zorunlu' gerekli)", () => {
  const k = kinds("Aranan Nitelikler\nJava bilgisi, tercihen Spring\nResponsibilities\nDocker kullanımı zorunludur");
  assert.equal(k[0], "preferred:Java bilgisi, tercihen Spring");
  assert.equal(k[1], "required:Docker kullanımı zorunludur");
});

test("bölümler: başlık gibi görünen normal cümle başlık sayılmaz", () => {
  const k = kinds("Gerekli olduğunda mesai yapmak\nPython");
  assert.deepEqual(k, ["other:Gerekli olduğunda mesai yapmak", "other:Python"]);
});

test("bölümler: boş metin boş dizi; başlıksız metin tümü 'other'", () => {
  assert.deepEqual(splitSegments(""), []);
  assert.ok(splitSegments("Python bilen aranıyor. Docker da olur.").every((s) => s.kind === "other" || s.kind === "preferred"));
});

const years = (d: string) => requiredYears(splitSegments(d));

test("yıl: '3+ years of experience', 'en az 3 yıl deneyim', '3-5 yıl' (alt sınır), 'five years'", () => {
  assert.equal(years("Requirements:\n3+ years of experience with Python"), 3);
  assert.equal(years("Aranan Nitelikler:\nEn az 3 yıl deneyimli"), 3);
  assert.equal(years("Aranan Nitelikler:\n3-5 yıl deneyim"), 3);
  assert.equal(years("Requirements:\nfive years of professional experience"), 5);
  assert.equal(years("2 yıllık iş tecrübesi"), 2);
});

test("yıl: deneyim sözcüğü yoksa, 'years old'/kuruluş yılı ise sayılmaz; en yüksek alınır; tercih edilenler hariç", () => {
  assert.equal(years("We have 10 years of company history"), null);
  assert.equal(years("Kurucumuz 15 yıldır sektörde"), null);
  assert.equal(years("Requirements:\n5 years of experience in Java\n2 years of experience with Docker"), 5);
  assert.equal(years("Nice to have:\n8 years of experience"), null);
  assert.equal(years("Backend Developer"), null);
});

test("eğitim: lisans / yüksek lisans / doktora / ön lisans ayrı düzeyler", () => {
  assert.deepEqual(eduLevels("Bilgisayar Mühendisliği lisans mezunu"), [2]);
  assert.deepEqual(eduLevels("Yüksek lisans yapmış"), [3]);
  assert.deepEqual(eduLevels("PhD or Master's"), [4, 3]);
  assert.deepEqual(eduLevels("Önlisans mezunu"), [1]);
});

test("eğitim: istenen asgari düzey; 'veya' en düşüğü alır, tercih ve öğrenci ilanı sayılmaz", () => {
  const e = (d: string) => requiredEducation(splitSegments(d));
  assert.equal(e("Requirements:\nBachelor's or Master's degree in Computer Science"), 2);
  assert.equal(e("Aranan Nitelikler\nÜniversitelerin bilgisayar mühendisliği bölümlerinden mezun"), 2);
  assert.equal(e("Aranan Nitelikler\nYüksek lisans mezunu"), 3);
  assert.equal(e("Tercih Sebebi\nYüksek lisans mezunu"), null);
  assert.equal(e("Lisans öğrencisi olan stajyer adayları"), null);
  assert.equal(e("Python"), null);
  // S-4: MYO / meslek lisesi / önlisans "Lisans" sayılmaz.
  assert.equal(e("Aranan Nitelikler\nMeslek Yüksekokulu ilgili bölümlerinden mezun"), 1);
  assert.equal(e("Aranan Nitelikler\nMYO mezunu"), 1);
  assert.equal(e("Aranan Nitelikler\nÖnlisans mezunu"), 1);
  assert.equal(e("Aranan Nitelikler\nMeslek lisesi mezunu"), 0);
  assert.equal(e("Aranan Nitelikler\nMeslek Yüksekokulu veya Meslek Lisesi mezunu"), 0);
  assert.equal(e("Aranan Nitelikler\nMeslek lisesi"), 0);
});

test("kullanıcı eğitimi: dereceden, yoksa okul/bölüm sözcüklerinden", () => {
  assert.equal(userEducationLevel("B.Sc. Computer Engineering"), 2);
  assert.equal(userEducationLevel("Yüksek Lisans, Bilgisayar Mühendisliği"), 3);
  assert.equal(userEducationLevel("Bilgisayar Mühendisliği", "MCBU"), 2);
  assert.equal(userEducationLevel("Kurs", "Belirsiz Akademi"), null);
});

test("diller: bağlamlı istek ('İleri düzeyde İngilizce', 'fluent German'); tercih ve bağlamsız anma sayılmaz", () => {
  const l = (d: string) => requiredLanguages(splitSegments(d));
  assert.deepEqual(l("Aranan Nitelikler\nİleri düzeyde İngilizce bilgisi"), ["en"]);
  assert.deepEqual(l("Requirements:\nFluent German and English").sort(), ["de", "en"]);
  assert.deepEqual(l("Tercih Sebebi\nAlmanca bilgisi"), []);
  assert.deepEqual(l("Our London office speaks English"), []);
});

test("ilan dili: tr/en/de, kısa metinde null", () => {
  assert.equal(textLang(""), null);
  assert.equal(textLang("Backend Developer"), null);
  assert.equal(textLang("Bu pozisyon için deneyim ve tercihen Docker"), "tr");
  assert.equal(textLang("We are looking for a developer with experience in the team and our skills."), "en");
  assert.equal(textLang("Wir suchen einen Entwickler mit Erfahrung und der Teamfähigkeit"), "de");
});

test("BM25: ilgili ilan ilgisizden yüksek; sonuçlar 0..1; boş sorgu/küme sıfır", () => {
  const q = queryOf("python django postgresql rest api backend geliştirici");
  const docs = [docOf("Backend developer using Python Django and PostgreSQL REST APIs"), docOf("Muhasebe uzmanı: fatura ve bordro işlemleri"), docOf("Java Spring developer")];
  const s = bm25Scores(q, docs);
  assert.ok(s[0] > s[2] && s[2] >= s[1], JSON.stringify(s));
  assert.ok(s.every((x) => x >= 0 && x <= 1));
  assert.deepEqual(bm25Scores(new Map(), docs), [0, 0, 0]);
  assert.deepEqual(bm25Scores(q, []), []);
});

test("BM25: tavan yüzdesi: küme zayıfsa en iyi ilan bile 1 almaz; güçlüyse 1", () => {
  const q = queryOf("python django postgresql docker kubernetes terraform aws linux git");
  const weak = bm25Scores(q, [docOf("python"), docOf("muhasebe")]);
  assert.ok(weak[0] < 0.5, String(weak[0]));
  const strong = bm25Scores(q, [docOf("python django postgresql docker kubernetes terraform aws linux git"), docOf("muhasebe")]);
  assert.equal(strong[0], 1);
});

test("BM25: gövdeleme ve Türkçe/İngilizce çoğul: 'developers' ~ 'developer', 'sunucular' ~ 'sunucu'", () => {
  const s = bm25Scores(queryOf("developer sunucu"), [docOf("developers sunucular"), docOf("alakasız metin burada")]);
  assert.ok(s[0] > 0.5 && s[1] === 0);
});
