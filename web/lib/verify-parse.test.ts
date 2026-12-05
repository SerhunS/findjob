import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { atsBoardUrl, brandMatches, detectApplyMethod, extractEmails, findCareersLink, isClosedPage, isPublicUrl, voteStatus, websiteCandidates } from "./verify-parse";

const fx = (n: string) => readFileSync(new URL(`./fixtures/verify/${n}.fx`, import.meta.url), "utf8");

test("extractEmails: mailto + görünür, noreply ve görsel adı elenir, tercihliler önce", () => {
  assert.deepEqual(extractEmails(fx("acme.com")), ["ik@acme.com"]);
  assert.deepEqual(extractEmails(fx("acme.com_contact")), ["info@acme.com", "destek@acme.com"]);
  assert.deepEqual(extractEmails("Yaz: info@x.com, sonra Kariyer@X.com; logo@2x.png a@b.svg no-reply@x.com"), ["kariyer@x.com", "info@x.com"]);
  assert.deepEqual(extractEmails("ik [at] firma.com.tr"), ["ik@firma.com.tr"]);
  assert.deepEqual(extractEmails("test@example.com"), []);
});

test("brandMatches: başlık/marka firma adını içermeli", () => {
  assert.equal(brandMatches(fx("acme.com"), "Acme Corp"), true);
  assert.equal(brandMatches(fx("acme.com"), "Yıldızhan Teks. San. Tic. Ltd. Şti."), false);
  assert.equal(brandMatches("<title>Domain for sale</title>", "Acme"), false);
  assert.equal(brandMatches("<title>Ab</title>", "Ab"), false); // çok kısa ad güvenilmez
});

test("websiteCandidates: kayıtlı site, açıklama bağlantısı, ad tahmini; iç ağ ve ATS elenir", () => {
  const d = "Bize bak https://www.acme.io/hakkimizda ve https://boards.greenhouse.io/acme ve http://10.0.0.1/x";
  assert.deepEqual(websiteCandidates({ name: "Acme Corp", website: "https://acme.com/" }, d, false), ["https://acme.com", "https://www.acme.io", "https://acme.com.tr"]);
  assert.deepEqual(websiteCandidates({ name: "Acme Corp" }, null, true), ["https://acme.com.tr", "https://acme.com"]);
  assert.deepEqual(websiteCandidates({ name: "Gizli Firma" }, null, true), []);
});

test("isPublicUrl", () => {
  for (const u of ["http://localhost/x", "http://127.0.0.1", "http://[::1]/", "http://intranet/x", "http://db.internal/", "file:///etc/passwd", "ftp://a.com"]) assert.equal(isPublicUrl(u), false, u);
  assert.equal(isPublicUrl("https://acme.com.tr/x"), true);
});

test("findCareersLink: ana sayfadaki kariyer bağlantısı", () => {
  assert.equal(findCareersLink(fx("acme.com"), "https://acme.com/"), "https://acme.com/careers");
  assert.equal(findCareersLink('<a href="/hakkimizda">Kariyerci</a>', "https://a.com"), null);
});

test("isClosedPage: 404/410 ve kapanış metni", () => {
  assert.equal(isClosedPage(404, ""), true);
  assert.equal(isClosedPage(410, ""), true);
  assert.equal(isClosedPage(200, fx("closed-page")), true);
  assert.equal(isClosedPage(200, "<p>This position is no longer accepting applications</p>"), true);
  assert.equal(isClosedPage(200, "<h1>Backend Developer</h1> Başvur"), false);
  assert.equal(isClosedPage(500, "ilan yayından kaldırıldı"), false);
});

test("detectApplyMethod", () => {
  const base = { url: "https://boards.greenhouse.io/acme/jobs/1", source: "greenhouse:acme" };
  assert.deepEqual(detectApplyMethod({ ...base, description: "CV'nizi kariyer@acme.com adresine gönderin" }), { method: "email", email: "kariyer@acme.com" });
  assert.deepEqual(detectApplyMethod({ ...base, description: "Sorular: legal-team@acme.com" }), { method: "ats", email: null }); // tercihsiz adres ATS'yi geçmez
  assert.equal(detectApplyMethod({ url: "https://jobs.lever.co/x/1", source: "lever:x" }).method, "ats");
  assert.equal(detectApplyMethod({ url: "https://www.kariyer.net/is-ilani/1", source: "kariyer.net" }).method, "kariyer.net");
  assert.equal(detectApplyMethod({ url: "https://www.linkedin.com/jobs/view/1", source: "remotive" }).method, "linkedin");
  assert.deepEqual(detectApplyMethod({ url: "https://acme.com/job/1", source: "remotive", description: "mail: legal-team@acme.com" }), { method: "email", email: "legal-team@acme.com" });
  assert.equal(detectApplyMethod({ url: "https://acme.com/job/1", source: "remotive" }).method, "site");
});

test("atsBoardUrl ve voteStatus", () => {
  assert.equal(atsBoardUrl("greenhouse:acme"), "https://boards.greenhouse.io/acme");
  assert.equal(atsBoardUrl("lever:acme"), "https://jobs.lever.co/acme");
  assert.equal(atsBoardUrl("kariyer.net"), null);
  assert.equal(voteStatus(0, 0), "unverified");
  assert.equal(voteStatus(2, 0), "verified");
  assert.equal(voteStatus(1, 1), "disputed");
  assert.equal(voteStatus(0, 3), "unverified");
});
