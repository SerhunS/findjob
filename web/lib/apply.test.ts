import assert from "node:assert/strict";
import { test } from "node:test";
import { buildMailto, detectApply, emailsIn, MAILTO_MAX, mailSubject, sourceLabel } from "./apply";

test("emailsIn: bulur, küçültür, tekrarı ve noreply'ı atar", () => {
  assert.deepEqual(emailsIn("Başvuru: IK@Acme.com veya ik@acme.com, noreply@acme.com, no-reply@x.io"), ["ik@acme.com"]);
  assert.deepEqual(emailsIn(null), []);
});

test("sourceLabel: kaynak türü ve LinkedIn adresi", () => {
  assert.equal(sourceLabel("kariyer"), "kariyer.net");
  assert.equal(sourceLabel("greenhouse:acme"), "Greenhouse");
  assert.equal(sourceLabel("custom", "https://www.linkedin.com/jobs/view/1"), "LinkedIn");
  assert.equal(sourceLabel("bilinmeyen"), "firma sayfası");
});

test("detectApply: ilan metnindeki mail > firma kanıtı > ilan bağlantısı", () => {
  const base = { source: "kariyer", url: "https://k.example/1", description: "Detay", evidenceEmails: [] as string[] };
  assert.deepEqual(detectApply(base), { kind: "link", url: "https://k.example/1", label: "kariyer.net" });
  assert.deepEqual(detectApply({ ...base, evidenceEmails: ["IK@firma.example"] }), { kind: "mail", to: "ik@firma.example" });
  assert.deepEqual(detectApply({ ...base, description: "CV'nizi jobs@firma.example adresine gönderin", evidenceEmails: ["ik@firma.example"] }), { kind: "mail", to: "jobs@firma.example" });
  assert.equal(detectApply({ ...base, evidenceEmails: ["noreply@firma.example"] }).kind, "link");
});

test("buildMailto: kodlar, çözülünce özgün metin; uzunsa sınır altına kısaltır", () => {
  const body = "Merhaba,\n\nşğıİöüç & = ? # 100%\n\nSaygılarımla";
  const url = buildMailto("ik@firma.example", mailSubject("tr", "Backend Developer / Kıdemli"), body);
  assert.ok(url.startsWith("mailto:ik@firma.example?subject="));
  assert.ok(!/[\n ]/.test(url));
  const q = new URLSearchParams(url.slice(url.indexOf("?") + 1));
  assert.equal(q.get("subject"), "Başvuru: Backend Developer / Kıdemli");
  assert.equal(q.get("body"), body);
  const long = buildMailto("a@b.co", "S", "ş".repeat(3000) + " son");
  assert.ok(long.length <= MAILTO_MAX);
  assert.ok(long.length > 500);
});
