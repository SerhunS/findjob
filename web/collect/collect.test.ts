import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { boardEntry, fetchBoard, parseAshby, parseGreenhouse, parseLever, parsePersonio, parseRecruitee, parseSmartRecruiters, parseTeamtailor, parseWorkable, srDetailText, xmlTag } from "./boards";
import { parseKariyerDetail, parseKariyerSearch } from "./kariyer";
import { htmlToText, normalizeCompanyName } from "./normalize";
import { parseArbeitnow, parseRemoteOk } from "./remote";

const fx = (n: string) => JSON.parse(readFileSync(new URL(`./fixtures/${n}.json`, import.meta.url), "utf8"));
const fxText = (n: string) => readFileSync(new URL(`./fixtures/${n}`, import.meta.url), "utf8");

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

test("remoteok: yasal uyarı satırı ve başlıksız ilan atlanır, kaynak linki korunur", () => {
  const jobs = parseRemoteOk(fx("remoteok"));
  assert.deepEqual(jobs.map((j) => j.externalId), ["1001", "1002"]);
  assert.equal(jobs[0].source, "remoteok");
  assert.equal(jobs[0].url, "https://remoteok.com/remote-jobs/remote-senior-backend-engineer-acme-cloud-1001");
  assert.equal(jobs[1].url, "https://remoteok.com/remote-jobs/remote-qa-engineer-beta-labs-1002");
  assert.equal(jobs[0].remote, true);
  assert.equal(jobs[0].companyName, "Acme Cloud");
  assert.match(jobs[0].description ?? "", /Build APIs in Go\.\n5\+ years/);
  assert.equal(jobs[0].postedAt?.getTime(), 1795000000000);
  assert.equal(jobs[1].postedAt, null);
  assert.equal(jobs[1].description, null);
  assert.deepEqual(parseRemoteOk({}), []);
});

test("arbeitnow: yalnız uzaktan ilanlar", () => {
  const jobs = parseArbeitnow(fx("arbeitnow"));
  assert.deepEqual(jobs.map((j) => j.title), ["Frontend Developer"]);
  assert.equal(jobs[0].source, "arbeitnow");
  assert.equal(jobs[0].description, "React & TypeScript");
  assert.equal(jobs[0].postedAt?.getTime(), 1795000000000);
});

test("workable: firma adı yanıttan, konum ülke koduyla, açıklama + gereksinimler", () => {
  const jobs = parseWorkable(fx("workable"), "ornek", "Ornek");
  assert.equal(jobs.length, 2);
  assert.equal(jobs[0].source, "workable:ornek");
  assert.equal(jobs[0].companyName, "Örnek Yazılım");
  assert.equal(jobs[0].country, "TR");
  assert.equal(jobs[0].location, "İstanbul, İstanbul, Turkey");
  assert.equal(jobs[0].remote, false);
  assert.match(jobs[0].description ?? "", /Node\.js & PostgreSQL\n0-2 yıl/);
  assert.equal(jobs[0].postedAt?.toISOString().slice(0, 10), "2026-11-25");
  assert.equal(jobs[1].remote, true);
  assert.equal(jobs[1].url, "https://apply.workable.com/ornek/j/EF56GH78/");
  assert.equal(jobs[1].location, "Berlin, Germany");
  assert.equal(jobs[1].postedAt?.toISOString().slice(0, 10), "2026-11-20");
});

test("smartrecruiters: liste + detay metni; ülke kodu büyük harf", () => {
  const jobs = parseSmartRecruiters(fx("smartrecruiters"), "OrnekTech");
  assert.equal(jobs.length, 2);
  assert.equal(jobs[0].url, "https://jobs.smartrecruiters.com/OrnekTech/744000012345678");
  assert.equal(jobs[0].country, "TR");
  assert.equal(jobs[0].companyName, "Örnek Tech");
  assert.equal(jobs[0].location, "Ankara, Ankara, Turkey");
  assert.equal(jobs[1].remote, true);
  assert.equal(srDetailText(fx("smartrecruiters-detail")), "We build fintech.\nWrite Java services.\nComputer Engineering student");
  assert.equal(srDetailText({}), null);
});

test("smartrecruiters fetchBoard: Türkiye ilanının açıklaması detay çağrısıyla dolar", async () => {
  const calls: string[] = [];
  const f = (async (url: string) => {
    calls.push(url);
    if (url.includes("/postings?")) return new Response(JSON.stringify(fx("smartrecruiters")));
    if (url.endsWith("/744000012345678")) return new Response(JSON.stringify(fx("smartrecruiters-detail")));
    return new Response("", { status: 404 });
  }) as unknown as typeof fetch;
  const jobs = await fetchBoard("smartrecruiters", "OrnekTech|Örnek Tech", f);
  assert.match(jobs.find((j) => j.country === "TR")?.description ?? "", /Write Java services/);
  assert.equal(jobs.find((j) => j.country === "PT")?.description, null);
  assert.equal(calls[1], "https://api.smartrecruiters.com/v1/companies/OrnekTech/postings/744000012345678");
});

test("recruitee: yayımlanmamış ilan atlanır, tarih UTC", () => {
  const jobs = parseRecruitee(fx("recruitee"), "ornek");
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].country, "TR");
  assert.equal(jobs[0].companyName, "Örnek A.Ş.");
  assert.equal(jobs[0].description, "React\nTypeScript");
  assert.equal(jobs[0].postedAt?.toISOString(), "2026-11-27T08:00:00.000Z");
});

test("teamtailor RSS: CDATA ve kaçışlı açıklama, tt: konum, uzaktan durumu", () => {
  const jobs = parseTeamtailor(fxText("teamtailor.xml"), "ornekoyun");
  assert.equal(jobs.length, 2);
  assert.equal(jobs[0].companyName, "Örnek Oyun");
  assert.equal(jobs[0].location, "İstanbul, Turkey");
  assert.equal(jobs[0].remote, false);
  assert.equal(jobs[0].description, "C# & Unity, 2+ yıl");
  assert.equal(jobs[0].postedAt?.toISOString(), "2026-11-25T09:00:00.000Z");
  assert.equal(jobs[1].title, "Backend & Infra Engineer");
  assert.equal(jobs[1].description, "Go");
  assert.equal(jobs[1].remote, true);
  assert.equal(jobs[1].postedAt, null);
});

test("personio XML: bölümler birleşir, alt firma adı, uzaktan ofis", () => {
  const jobs = parsePersonio(fxText("personio.xml"), "ornekbulut", "Ornekbulut");
  assert.equal(jobs.length, 2);
  assert.equal(jobs[0].url, "https://ornekbulut.jobs.personio.de/job/987");
  assert.equal(jobs[0].companyName, "Örnek Bulut");
  assert.match(jobs[0].description ?? "", /Your tasks\nKubernetes ve Terraform\nYour profile\n3\+ years/);
  assert.equal(jobs[0].remote, null);
  assert.equal(jobs[1].companyName, "Ornekbulut");
  assert.equal(jobs[1].remote, true);
});

test("xmlTag ve boardEntry", () => {
  assert.equal(xmlTag("<a:b x='1'>A &amp; B</a:b>", "b"), "A & B");
  assert.equal(xmlTag("<b><![CDATA[<p>x &amp;</p>]]></b>", "b"), "<p>x &amp;</p>");
  assert.equal(xmlTag("<c>y</c>", "b"), "");
  assert.deepEqual(boardEntry("getir|Getir"), { slug: "getir", name: "Getir" });
  assert.deepEqual(boardEntry("insider"), { slug: "insider", name: "Insider" });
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
