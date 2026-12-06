import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { headingSection, segmentAd, sentenceSection, type AdSection } from "./ad-sections";

type Ad = { id: string; title: string; description: string };
const ads: Ad[] = JSON.parse(readFileSync(new URL("./fixtures/real-jobs-g1.json", import.meta.url), "utf8"));
const ad = (id: string) => ads.find((a) => a.id === id)!.description;
const secs = (t: string) => segmentAd(t).map((b) => b.section);
const heads = (t: string) => segmentAd(t).filter((b) => b.heading).map((b) => `${b.section}:${b.heading}`);

test("başlık sözlüğü: TR görev/nitelik/tercih/yan hak/hakkımızda/hukuki", () => {
  const table: [string, AdSection][] = [
    ["Görev ve Sorumluluklar", "duties"], ["İş Tanımı", "duties"], ["GÖREV TANIMI", "duties"], ["Rol ve Sorumluluklar", "duties"], ["Sizi Neler Bekliyor, Sorumluluklarınız Neler Olacak?", "duties"],
    ["Aranan Nitelikler", "requirements"], ["Genel Nitelikler", "requirements"], ["Gereksinimler", "requirements"], ["Beklediğimiz Nitelikler Neler Olacak?", "requirements"], ["Aday Kriterleri", "requirements"],
    ["Tercih Sebebi", "preferred"], ["Tercihen", "preferred"], ["Tercih Edilen Nitelikler", "preferred"],
    ["Yan Haklar", "benefits"], ["Neler Sunuyoruz", "benefits"],
    ["Hakkımızda", "about"], ["Biz Kimiz?", "about"], ["Şirket Hakkında", "about"],
    ["KVKK Aydınlatma Metni", "legal"], ["Gizlilik Politikası", "legal"],
  ];
  for (const [h, want] of table) assert.equal(headingSection(h), want, h);
});

test("başlık sözlüğü: EN görev/nitelik/tercih/yan hak/hakkımızda/hukuki (büyük harf, kesme işareti, iki nokta)", () => {
  const table: [string, AdSection][] = [
    ["What you'll do:", "duties"], ["WHAT YOU’LL ACHIEVE", "duties"], ["The Role", "duties"], ["Responsibilities", "duties"], ["Role Overview", "duties"],
    ["Requirements", "requirements"], ["Qualifications:", "requirements"], ["What you'll need", "requirements"], ["You have", "requirements"], ["Who You Are:", "requirements"],
    ["Minimum qualifications", "requirements"], ["Must have", "requirements"], ["SKILLS YOU’LL NEED TO BRING", "requirements"], ["What we look for:", "requirements"],
    ["Nice to have", "preferred"], ["NICE TO HAVES", "preferred"], ["Bonus Points", "preferred"], ["Preferred qualifications", "preferred"], ["Additional Qualifications", "preferred"],
    ["Benefits", "benefits"], ["Perks & Benefits", "benefits"], ["What we offer", "benefits"], ["Compensation", "benefits"],
    ["About Us", "about"], ["About the team", "about"], ["WHO WE ARE", "about"],
    ["Equal Opportunity", "legal"], ["EQUAL OPPORTUNITY & ACCOMMODATIONS", "legal"], ["Privacy and AI Guidelines", "legal"], ["Reasonable Accommodations", "legal"],
  ];
  for (const [h, want] of table) assert.equal(headingSection(h), want, h);
});

test("bilinmeyen / madde gibi satırlar başlık değildir", () => {
  for (const l of ["Requirements gathering and analysis", "Gerekli olduğunda mesai yapmak", "Experience with Python", "Build and maintain services", "Kaizen"]) assert.equal(headingSection(l), null, l);
});

test("gerçek ilan 1: kariyer.net Yazılım Stajyeri (Tunca): giriş hakkında, görev ve sorumluluklar, aranan nitelikler", () => {
  const b = segmentAd(ad("tunca-yazilim-stajyeri"));
  assert.deepEqual(b.map((x) => x.section), ["about", "duties", "requirements"]);
  assert.equal(b[1].lines.length, 6);
  assert.match(b[1].lines[4], /kod inceleme/);
  assert.match(b[1].lines[5], /bilgi güvenliği/);
  assert.equal(b[2].lines.length, 2);
});

test("gerçek ilan 2: Notion stajyer: WHO WE ARE hakkında; ACHIEVE görev; QUALIFICATIONS ve SKILLS gerekli; NICE TO HAVES tercih; NOTE ON AI diğer; EEO hukuki", () => {
  assert.deepEqual(heads(ad("8c3e70cd-2e1e-48d8-a68a-b759fedd2561")), [
    "about:WHO WE ARE",
    "duties:WHAT YOU'LL ACHIEVE",
    "requirements:QUALIFICATIONS",
    "requirements:SKILLS YOU’LL NEED TO BRING",
    "preferred:NICE TO HAVES",
    "other:A NOTE ON AI",
    "legal:EQUAL OPPORTUNITY & ACCOMMODATIONS",
  ]);
});

test("gerçek ilanlar: Datadog 'Who You Are' nitelik, 'Benefits and Growth' yan hak, 'Equal Opportunity at Datadog' hukuki", () => {
  assert.deepEqual(heads(ad("5c65b32c-17ea-4158-8f43-7f2408937921")).slice(0, 4), ["duties:What You’ll Do", "requirements:Who You Are", "benefits:Benefits and Growth", "about:About Datadog"]);
});

test("başlıktan önceki giriş 'about'; hiç başlık yoksa tümü 'body'", () => {
  assert.deepEqual(secs("We are a startup.\nRequirements:\n- Python"), ["about", "requirements"]);
  assert.deepEqual(secs("Python bilen aranıyor.\nDocker da olur."), ["body"]);
  assert.deepEqual(secs(""), []);
});

test("satır içi 'Başlık: metin', markdown ve kalın başlık", () => {
  const b = segmentAd("Requirements: Python and SQL\n## Nice to have\n- Go\n**Benefits**\nFree lunch");
  assert.deepEqual(b.map((x) => [x.section, x.lines.join("|")]), [["requirements", "Python and SQL"], ["preferred", "- Go"], ["benefits", "Free lunch"]]);
});

test("başlık biçimleri: sondaki noktalı virgül, çizgili alt başlık, bölüm sonrası tekrar eden başlık", () => {
  assert.deepEqual(secs("GENEL NİTELİKLER ;\nExcel bilgisi\nAranan Nitelikler - İş Gereklilikleri\nSAP"), ["requirements", "requirements"]);
  assert.deepEqual(secs("Aranan Nitelikler\nA\nTercih Sebebi\nB\nAranan Nitelikler\nC"), ["requirements", "preferred", "requirements"]);
});

test("madde işaretli düz satır başlık sayılmaz; iki nokta ile biten madde başlık sayılır", () => {
  assert.deepEqual(secs("Requirements:\n- Requirements gathering\n- Responsibilities matrix"), ["requirements"]);
  assert.deepEqual(secs("Intro text here.\n- Requirements:\n- Python"), ["about", "requirements"]);
});

test("tanınmayan BÜYÜK HARF başlık bölümü bitirir ('other'); hepsi büyük harfli metinde ipucu kapalı", () => {
  assert.deepEqual(secs("Requirements:\n- Python\nTECH STACK\nGo, Kafka"), ["requirements", "other"]);
  assert.deepEqual(secs("ARANAN NİTELİKLER\nPYTHON BİLGİSİ\nDOCKER KULLANIMI\nGİT"), ["requirements"]);
});

test("kariyer.net: başlıksız giriş listesi (virgülle biten / '-' maddeleri) nitelik sayılır, düz cümleler hakkında", () => {
  const pls = segmentAd(ad("fbe595e6-c57b-4e2a-b1c1-df5d980b8126")); // Üretim Mühendisi: giriş + Genel Nitelikler + Rol ve Sorumluluklar
  assert.deepEqual(pls.map((b) => b.section), ["about", "requirements", "duties"]);
  const orman = segmentAd(ad("d82f5a23-a1e7-4f61-b7a7-ce2c531d2fb2"));
  assert.deepEqual(orman.map((b) => b.section), ["about", "requirements", "about", "duties"]);
  assert.match(orman[1].lines.join(" "), /MS Office/);
});

test("cümle düzeyi: uyum, yan hak, müşteri tanıtımı cümleleri bulunduğu bölümden bağımsız", () => {
  assert.equal(sentenceSection("Kurum prosedürlerine ve bilgi güvenliği ilkelerine uygun hareket etmek.", "duties"), "legal");
  assert.equal(sentenceSection("Experience with compliance programs (SOC 2).", "requirements"), "requirements");
  assert.equal(sentenceSection("Ability to comply with company security policies.", "requirements"), "legal");
  assert.equal(sentenceSection("The base salary range is $120,000 - $150,000.", "requirements"), "benefits");
  assert.equal(sentenceSection("We have notable customers like Notion, Linear, Shopify.", "duties"), "about");
  assert.equal(sentenceSection("Python bilgisi", "requirements"), "requirements");
  assert.equal(sentenceSection("anything", "legal"), "legal");
});
