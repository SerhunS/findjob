import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { composeMail, countWords, MAIL_MAX_WORDS, rankFacts, ruleMail, validateMailBody, type MailInput } from "./apply-mail";

afterEach(() => {
  delete process.env.AI_BASE_URL;
});

const FACTS = [
  { kind: "education", data: { school: "Manisa Celal Bayar Üniversitesi", degree: "Bilgisayar Mühendisliği" } },
  { kind: "experience", data: { company: "Acme Yazılım", title: "Teknik Destek Uzmanı", start: "2023-01", end: "", bullets: ["POS destek"] } },
  { kind: "skill", data: { category: "Diller", items: ["TypeScript", "PostgreSQL", "Rust"] } },
  { kind: "project", data: { name: "FindJob", description: "İş ilanı toplayan web sitesi. İkinci cümle." } },
];
const TR: MailInput = { lang: "tr", name: "Ada Yılmaz", jobTitle: "Backend Developer", company: "Birlik Teknoloji", where: "kariyer.net üzerinde", ad: "PostgreSQL ve TypeScript bilen backend geliştirici aranıyor.", facts: FACTS, links: ["GitHub: https://github.com/ada"] };
const EN: MailInput = { ...TR, lang: "en", where: "on LinkedIn", ad: "We need a backend developer with PostgreSQL.", links: [] };

const aiFetch = (content: unknown): typeof fetch => (async () => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(content) } }] }))) as unknown as typeof fetch;

test("rankFacts: ilanla örtüşen gerçekler öne", () => {
  const top = rankFacts(FACTS, TR.ad, 2).map((f) => f.kind);
  assert.equal(top[0], "skill");
  assert.equal(rankFacts(FACTS, "alakasız metin", 3).length, 3);
});

test("ruleMail: Türkçe şablon, 120 sözcük altı, ilan ve konum bilgisi, CV cümlesi, imza", () => {
  const m = ruleMail(TR);
  assert.ok(countWords(m) <= MAIL_MAX_WORDS);
  assert.match(m, /^Merhaba,/);
  assert.match(m, /Birlik Teknoloji firmasının Backend Developer ilanını kariyer\.net üzerinde gördüm/);
  assert.match(m, /CV'm ektedir\./);
  assert.match(m, /Saygılarımla,\nAda Yılmaz\nGitHub: https:\/\/github\.com\/ada$/);
  assert.match(m, /- Beceriler: TypeScript, PostgreSQL/); // yalnız ilanda geçen beceriler
  assert.ok(!m.includes("Rust"));
});

test("ruleMail: İngilizce; çok uzun gerçeklerde iddialar atılır ama sınır aşılmaz", () => {
  assert.match(ruleMail(EN), /Please find my CV attached\./);
  const big = { ...TR, facts: Array.from({ length: 5 }, () => ({ kind: "experience", data: { title: "çok ".repeat(30).trim(), company: "x" } })) };
  const m = ruleMail(big);
  assert.ok(countWords(m) <= MAIL_MAX_WORDS);
  assert.match(m, /CV'm ektedir/);
});

test("validateMailBody: kaynaktaki iddialar geçer; uydurma sayı/özel ad/uzunluk/ektedir eksikliği reddedilir", () => {
  const ok = "Merhaba,\n\nBackend Developer ilanı için başvuruyorum. PostgreSQL ve TypeScript ile çalıştım; Acme Yazılım'da Teknik Destek Uzmanı idim.\n\nCV'm ektedir.";
  assert.equal(validateMailBody(ok, TR), true);
  assert.equal(validateMailBody(ok.replace("PostgreSQL ve", "10 yıl PostgreSQL ve"), TR), false); // uydurma sayı
  assert.equal(validateMailBody(ok.replace("Acme Yazılım", "Google"), TR), false); // uydurma özel ad
  assert.equal(validateMailBody(ok.replace("CV'm ektedir.", "Teşekkürler."), TR), false);
  assert.equal(validateMailBody(ok + " " + "kelime ".repeat(130), TR), false);
});

test("composeMail: geçerli yapay zekâ metni kullanılır, imza şablondan eklenir", async () => {
  process.env.AI_BASE_URL = "http://ai.invalid/v1";
  const body = "Merhaba,\n\nBackend Developer ilanı için başvuruyorum. PostgreSQL ve TypeScript biliyorum.\n\nCV'm ektedir.";
  const r = await composeMail(TR, { useAi: true, fetchImpl: aiFetch({ body }) });
  assert.equal(r.source, "ai");
  assert.ok(r.text.startsWith(body));
  assert.ok(r.text.endsWith("Saygılarımla,\nAda Yılmaz\nGitHub: https://github.com/ada"));
});

test("composeMail: uydurma, HTTP hatası, null ve kapalı yapay zekâ kural şablonuna düşer", async () => {
  process.env.AI_BASE_URL = "http://ai.invalid/v1";
  const bad = await composeMail(TR, { useAi: true, fetchImpl: aiFetch({ body: "Merhaba, 12 yıl Google deneyimim var. CV'm ektedir." }) });
  assert.equal(bad.source, "rules");
  const http = await composeMail(TR, { useAi: true, fetchImpl: (async () => new Response("x", { status: 500 })) as unknown as typeof fetch });
  assert.equal(http.source, "rules");
  const thrown = await composeMail(TR, { useAi: true, fetchImpl: (async () => { throw new Error("ağ"); }) as unknown as typeof fetch });
  assert.equal(thrown.source, "rules");
  let called = false;
  const off = await composeMail(TR, { useAi: false, fetchImpl: (async () => { called = true; return new Response("{}"); }) as unknown as typeof fetch });
  assert.equal(off.source, "rules");
  assert.equal(called, false);
});
