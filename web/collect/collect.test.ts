import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseAshby, parseGreenhouse, parseLever } from "./boards";
import { parseKariyerDetail, parseKariyerSearch } from "./kariyer";
import { htmlToText, normalizeCompanyName } from "./normalize";
import { parseRemotive } from "./remotive";

const fx = (n: string) => JSON.parse(readFileSync(new URL(`./fixtures/${n}.json`, import.meta.url), "utf8"));

test("kariyer.net: tekrar eden id, kötü bağlantı ve utm temizliği", () => {
  const jobs = parseKariyerSearch(fx("kariyer-search"));
  assert.deepEqual(jobs.map((j) => j.externalId), ["900001", "900002", "900003"]);
  assert.equal(jobs[0].url, "https://www.kariyer.net/is-ilani/ornek-teknoloji-yazilim-stajyer-900001");
  assert.equal(jobs[1].url, "https://jobs.example.com/apply/55?id=55");
  assert.equal(jobs[0].postedAt?.toISOString(), "2026-11-16T05:40:00.000Z");
  assert.equal(jobs[1].postedAt?.toISOString(), "2026-11-14T21:00:00.000Z");
  assert.deepEqual(jobs.map((j) => j.remote), [false, false, true]);
  assert.equal(jobs[0].country, "TR");
  assert.equal(parseKariyerSearch({}).length, 0);
});

test("kariyer.net detay: HTML metne çevrilir", () => {
  const t = parseKariyerDetail(fx("kariyer-detail")).description;
  assert.match(t ?? "", /Bilgisayar Mühendisliği öğrencisi/);
  assert.match(t ?? "", /React bilgisi/);
  assert.ok(!/</.test(t ?? ""));
  assert.deepEqual(parseKariyerDetail({}), { description: null, levelRaw: null, experienceMin: null, experienceMax: null, closed: false });
});

test("kariyer.net detay: Pozisyon Seviyesi + Deneyim (etiket-değer listesi ve anahtar-değer biçimleri)", () => {
  const a = parseKariyerDetail(fx("kariyer-detail-900101"));
  assert.deepEqual([a.levelRaw, a.experienceMin, a.experienceMax, a.closed], ["Uzman Yardımcısı", 1, 3, false]);
  assert.match(a.description ?? "", /React ve TypeScript/);
  const b = parseKariyerDetail(fx("kariyer-detail-900102"));
  assert.deepEqual([b.levelRaw, b.experienceMin, b.experienceMax], ["Yönetici", 6, null]);
  const c = parseKariyerDetail(fx("kariyer-detail-900104")); // "Deneyimli": yıl yok
  assert.deepEqual([c.levelRaw, c.experienceMin, c.experienceMax], ["Orta Düzey", null, null]);
  const old = parseKariyerDetail(fx("kariyer-detail")); // alanı olmayan eski örnek
  assert.deepEqual([old.levelRaw, old.experienceMin, old.closed], [null, null, false]);
});

test("kariyer.net detay: 'yayından kaldırıldı' yanıtı kapalı; açıklamalı ilan metninde geçse de kapanmaz", () => {
  assert.equal(parseKariyerDetail(fx("kariyer-detail-900103")).closed, true);
  assert.equal(parseKariyerDetail({ data: { jobGeneralInformation: { qualifications: "Bu ilan yayından kaldırıldı mı diye sorma" } } }).closed, false);
});

test("remotive", () => {
  const jobs = parseRemotive(fx("remotive"));
  assert.equal(jobs.length, 2);
  assert.equal(jobs[0].externalId, "1001");
  assert.equal(jobs[0].remote, true);
  assert.equal(jobs[0].companyName, "Acme Cloud");
  assert.match(jobs[0].description ?? "", /Build APIs in Go\.\n5\+ years/);
  assert.equal(jobs[1].postedAt, null);
  assert.equal(jobs[1].description, null);
});

test("greenhouse: entity-escape içerik çözülür, id'siz satır atlanır", () => {
  const jobs = parseGreenhouse(fx("greenhouse"), "demo", "Demo");
  assert.equal(jobs.length, 2);
  assert.equal(jobs[0].source, "greenhouse:demo");
  assert.equal(jobs[0].remote, true);
  assert.equal(jobs[0].description, "We use React & TypeScript.\n3 years experience");
  assert.equal(jobs[0].postedAt?.toISOString(), "2026-11-20T15:00:00.000Z");
  assert.equal(jobs[1].remote, null);
  assert.equal(jobs[1].companyName, "Demo");
});

test("lever", () => {
  const jobs = parseLever(fx("lever"), "demo", "Demo");
  assert.equal(jobs.length, 2);
  assert.equal(jobs[0].country, "SE");
  assert.equal(jobs[0].remote, false);
  assert.equal(jobs[0].description, "Join our interns.");
  assert.equal(jobs[1].remote, true);
  assert.equal(jobs[1].description, "Pipelines & ETL");
  assert.equal(jobs[0].postedAt?.getTime(), 1795000000000);
});

test("ashby: listelenmeyen ilan atlanır", () => {
  const jobs = parseAshby(fx("ashby"), "demo", "Demo");
  assert.deepEqual(jobs.map((j) => j.externalId), ["c1c1-0001", "c1c1-0003"]);
  assert.equal(jobs[0].country, "Germany");
  assert.equal(jobs[1].remote, true);
  assert.equal(jobs[1].description, "Swift & Kotlin");
});

test("normalizeCompanyName", () => {
  assert.equal(normalizeCompanyName("Yıldızhan Teks. San. Tic. Ltd Şti. "), "yildizhan teks");
  assert.equal(normalizeCompanyName("ÖRNEK Teknoloji A.Ş."), "ornek teknoloji");
  assert.equal(normalizeCompanyName("Acme, Inc."), "acme");
  assert.equal(normalizeCompanyName("Acme GmbH"), "acme");
  assert.equal(normalizeCompanyName("Gizli Firma"), null);
  assert.equal(normalizeCompanyName("  "), null);
  assert.equal(normalizeCompanyName(null), null);
  assert.equal(normalizeCompanyName("Inc"), "inc");
});

test("htmlToText", () => {
  assert.equal(htmlToText("<p>a&nbsp;b</p><p>c &#39;d&#39;</p>"), "a b\nc 'd'");
  assert.equal(htmlToText(""), null);
  assert.equal(htmlToText("x".repeat(50), 10)?.length, 10);
});
