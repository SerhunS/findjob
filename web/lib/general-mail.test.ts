import assert from "node:assert/strict";
import { test } from "node:test";
import { countWords, MAIL_MAX_WORDS, validateMailBody } from "./apply-mail";
import { companyLang, composeGeneralMail, fieldsText, generalInput, pickGeneralEmail, ruleGeneralMail } from "./general-mail";

const facts = [
  { kind: "experience", data: { company: "Örnek Yazılım", title: "Backend Geliştirici" } },
  { kind: "skill", data: { items: ["TypeScript", "PostgreSQL", "Docker"] } },
  { kind: "project", data: { name: "Sipariş API", description: "Restoranlar için sipariş servisi geliştirdim. Ek ayrıntı." } },
  { kind: "education", data: { degree: "Bilgisayar Mühendisliği", school: "MCBU" } },
];
const base = { name: "Ada Yılmaz", company: "Acme Yazılım", fields: ["backend", "frontend"], facts, links: ["https://github.com/ada-ornek"] };

test("kural şablonu Türkçe: firma, alanlar, 2-3 gerçek, ektedir, ≤120 sözcük", () => {
  const m = ruleGeneralMail(generalInput({ lang: "tr", ...base }));
  assert.match(m, /Acme Yazılım bünyesinde Backend, Frontend alanlarında/);
  assert.match(m, /genel başvurumu/);
  assert.match(m, /CV'm ektedir\./);
  assert.equal((m.match(/^- /gm) ?? []).length, 3);
  assert.ok(countWords(m) <= MAIL_MAX_WORDS);
  assert.match(m, /Ada Yılmaz/);
});

test("kural şablonu İngilizce ve uzun gerçeklerde 120 sözcük aşılmaz", () => {
  const long = Array.from({ length: 6 }, (_, k) => ({ kind: "project", data: { name: `Proje ${k}`, description: "bir iki üç dört beş altı yedi sekiz dokuz on onbir oniki" } }));
  const m = ruleGeneralMail(generalInput({ lang: "en", ...base, facts: long, links: Array(40).fill("https://x.example/aaa") }));
  assert.match(m, /general application for roles in Backend, Frontend at Acme Yazılım/);
  assert.match(m, /Please find my CV attached\./);
  assert.ok(countWords(m) <= MAIL_MAX_WORDS);
});

test("doğrulama: şablon metni geçer; uydurma sayı, firma ve ektedir'siz metin reddedilir", () => {
  const i = generalInput({ lang: "tr", ...base });
  const body = ruleGeneralMail(i).split("\n\nSaygılarımla")[0];
  assert.ok(validateMailBody(body, i));
  assert.ok(!validateMailBody(body.replace("CV'm ektedir.", "Teşekkürler."), i));
  assert.ok(!validateMailBody(body + "\n5 yıllık deneyimim var.", i));
  assert.ok(!validateMailBody(body + "\nAyrıca Google ile çalıştım.", i));
});

test("yapay zekâ geçerli gövde döndürürse kullanılır; uydurursa şablona düşer; kapalıysa çağrılmaz", async () => {
  const i = generalInput({ lang: "tr", ...base });
  const mk = (body: string) => (async () => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ body }) } }] }), { status: 200 })) as typeof fetch;
  process.env.AI_BASE_URL = "http://ai.invalid";
  const good = "Merhaba,\n\nAcme Yazılım bünyesinde Backend, Frontend alanlarında değerlendirilebilecek pozisyonlar için genel başvurumu iletmek istiyorum.\n\n- Backend Geliştirici, Örnek Yazılım\n\nCV'm ektedir.";
  assert.equal((await composeGeneralMail(i, { useAi: true, fetchImpl: mk(good) })).source, "ai");
  assert.equal((await composeGeneralMail(i, { useAi: true, fetchImpl: mk(good + "\nMicrosoft'ta 7 yıl çalıştım.") })).source, "rules");
  let called = false;
  const spy = (async () => ((called = true), new Response("{}"))) as typeof fetch;
  assert.equal((await composeGeneralMail(i, { useAi: false, fetchImpl: spy })).source, "rules");
  assert.equal(called, false);
  delete process.env.AI_BASE_URL;
});

test("dil: varsayılan Türkçe; yabancı ülke/uzantı İngilizce", () => {
  assert.equal(companyLang({ country: "Türkiye", website: null, emails: [] }), "tr");
  assert.equal(companyLang({ country: "Almanya", website: "https://x.de", emails: [] }), "en");
  assert.equal(companyLang({ country: null, website: "https://x.com.tr", emails: [] }), "tr");
  assert.equal(companyLang({ country: null, website: "https://acme.co.uk", emails: [] }), "en");
  assert.equal(companyLang({ country: null, website: "https://acme.com", emails: ["hr@acme.com"] }), "tr");
  assert.equal(companyLang({ country: null, website: null, emails: [] }), "tr");
});

test("alan metni ve e-posta seçimi", () => {
  assert.equal(fieldsText(["backend", "mobile", "qa", "game"], "tr"), "Backend, Mobil, Test / QA");
  assert.equal(fieldsText(["all_engineering"], "en"), "software and computer fields");
  assert.equal(fieldsText(["all_engineering"], "tr"), "yazılım ve bilgisayar");
  assert.equal(fieldsText(["all_engineering"], "tr", "computer_software"), "yazılım ve bilgisayar");
  assert.equal(pickGeneralEmail(["info@a.com", "ik@a.com"]), "ik@a.com");
  assert.equal(pickGeneralEmail(["info@a.com", "satis@a.com"]), "info@a.com");
  assert.equal(pickGeneralEmail([]), null);
});
