import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanUrl, draftFromText, fetchJobPage, parseJobHtml, parseJobText } from "./job-add";

test("cleanUrl: yalnız dış http(s); izleme parametreleri temizlenir", () => {
  assert.equal(cleanUrl("https://www.linkedin.com/jobs/view/123/?trackingId=x&refId=y&a=1#top"), "https://www.linkedin.com/jobs/view/123/?a=1");
  for (const bad of ["javascript:alert(1)", "http://localhost:3000/x", "http://127.0.0.1/x", "http://10.0.0.1/", "ftp://a.com/x", "yok", "https://intranet/x"]) assert.equal(cleanUrl(bad), null, bad);
});

test("parseJobText: unvan, 'Firma · Yer' ve ayrı satır düzenleri", () => {
  const a = parseJobText("Backend Developer\nAcme Teknoloji · İstanbul, Türkiye (Hibrit)\n\nBiz bir ekibiz.");
  assert.deepEqual([a.title, a.company, a.location], ["Backend Developer", "Acme Teknoloji", "İstanbul, Türkiye (Hibrit)"]);
  assert.match(a.description, /Biz bir ekibiz/);
  const b = parseJobText("Junior QA Engineer\nBeta Labs\nIzmir, Turkey\nAçıklama");
  assert.deepEqual([b.title, b.company, b.location], ["Junior QA Engineer", "Beta Labs", "Izmir, Turkey"]);
  assert.equal(parseJobText("").title, "");
});

const html = (t: string, d = "Ayrıntı") => `<html><head><meta property="og:title" content="${t}"><meta content="${d}" property="og:description"></head></html>`;

test("parseJobHtml: LinkedIn og:title ve düz başlık", () => {
  const a = parseJobHtml(html("Acme hiring Senior Backend Engineer in Istanbul, Turkey | LinkedIn", "Join &amp; build"));
  assert.deepEqual(a, { title: "Senior Backend Engineer", company: "Acme", location: "Istanbul, Turkey", description: "Join & build" });
  assert.equal(parseJobHtml(html("Frontend Developer | Beta"))?.title, "Frontend Developer | Beta");
  assert.equal(parseJobHtml("<html></html>"), null);
});

test("fetchJobPage: engel/yönlendirme/ağ hatası null döner", async () => {
  assert.equal(await fetchJobPage("https://x.com/a", async () => new Response("", { status: 999 })), null);
  assert.equal(await fetchJobPage("https://x.com/a", async () => new Response("", { status: 302 })), null);
  assert.equal(await fetchJobPage("https://x.com/a", async () => { throw new Error("ağ"); }), null);
  assert.equal((await fetchJobPage("https://x.com/a", async () => new Response(html("Dev | X"))))?.title, "Dev | X");
});

test("draftFromText: yapay zekâ varsa unvan/firma/yer ondan, yoksa/bozuksa kurallar", async () => {
  const text = "Satır bir\nSatır iki\nSatır üç";
  const ai = await draftFromText(text, "u", async () => ({ title: "Data Engineer", company: "Z", location: "Ankara" }), true);
  assert.deepEqual([ai.title, ai.company, ai.location, ai.description], ["Data Engineer", "Z", "Ankara", text]);
  assert.equal((await draftFromText(text, "u", async () => null, true)).title, "Satır bir");
  assert.equal((await draftFromText(text, "u", async () => ({ title: "X" }), false)).title, "Satır bir");
});
