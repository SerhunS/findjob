import assert from "node:assert/strict";
import { test } from "node:test";
import fixtures from "./fixtures/locations.json" with { type: "json" };
import { geoCode, jobGeo, parseLocation, remoteEligibility, trEligibility } from "./geo";

type Fx = { raw: string; source: string; places: string[]; remote: string | null; allTurkey: boolean };
const show = (raw: string, source: string) => {
  const g = parseLocation(raw, source);
  return { places: g.places.map(geoCode), remote: g.remote, allTurkey: g.allTurkey };
};

test("parseLocation: örnek set (kariyer.net, Greenhouse, Lever, Ashby, Remotive, LinkedIn) en az %98 doğru", () => {
  const rows = fixtures as Fx[];
  assert.ok(rows.length >= 60);
  const bad = rows.filter((r) => JSON.stringify(show(r.raw, r.source)) !== JSON.stringify({ places: r.places, remote: r.remote, allTurkey: r.allTurkey }));
  const acc = 1 - bad.length / rows.length;
  assert.ok(acc >= 0.98, `doğruluk ${(acc * 100).toFixed(1)}%: ${bad.map((b) => b.raw).join(" | ")}`);
});

test("parseLocation: boş, null, çöp metin", () => {
  assert.deepEqual(parseLocation(null), { places: [], remote: null, allTurkey: false });
  assert.deepEqual(parseLocation("   "), { places: [], remote: null, allTurkey: false });
  assert.deepEqual(parseLocation("Narnia"), { places: [], remote: null, allTurkey: false });
});
test("parseLocation: bilinmeyen şehir + bilinen ülke yalnız ülke kodu tutar; şehir nesnesi taşımaz", () => {
  assert.deepEqual(parseLocation("Gdynia, Poland").places, [{ countryCode: "PL" }]);
  assert.deepEqual(parseLocation("Berlin, Germany").places, [{ city: "Berlin", countryCode: "DE" }]);
});
test("parseLocation: İstanbul (Tümü) +80 il daha -> allTurkey; +5 il daha değil", () => {
  assert.equal(parseLocation("İstanbul (Tümü) +80 il daha", "kariyer.net").allTurkey, true);
  assert.equal(parseLocation("İstanbul (Tümü) +5 il daha", "kariyer.net").allTurkey, false);
});
test("geoCode: il plaka kodu, şehir slug, ülke", () => {
  assert.equal(geoCode({ city: "İzmir", countryCode: "TR" }), "TR-35");
  assert.equal(geoCode({ city: "Berlin", countryCode: "DE" }), "DE-berlin");
  assert.equal(geoCode({ countryCode: "DE" }), "DE");
});

const NO = [
  "US only",
  "Remote (US only)",
  "This role is open to USA residents only.",
  "You must be located in the US to apply.",
  "Must be based in the EU.",
  "Candidates must reside in the United Kingdom",
  "Must be authorized to work in the United States",
  "Work authorization in the US is required",
  "Valid EU work permit required",
  "UK right to work is required",
  "Must have the right to work in the UK",
  "Remote - US",
  "Remote, Canada",
  "Remote (UK)",
  "Anywhere in the US",
  "PST hours only",
  "Must work Pacific time zone hours",
  "EST time zone required",
  "Must overlap with US time zones",
  "US citizens only, security clearance required",
  "Only candidates from the United States will be considered",
  "Remote, LATAM",
];
const YES = [
  "Worldwide",
  "Remote - Anywhere in the world",
  "Work from anywhere",
  "Remote - EMEA",
  "Europe, including Turkey",
  "Türkiye'den başvurabilirsiniz",
  "Remote - Turkey",
  "Global remote team, candidates from all over the world",
];
const UNKNOWN = ["Remote", "Remote - Europe", "", "We offer a competitive salary and a friendly team.", "Remote - APAC"];

test("remoteEligibility: Türkiye'den başvurulamaz kalıpları", () => {
  for (const t of NO) assert.equal(remoteEligibility(t), "no", t);
});
test("remoteEligibility: açıkça uygun kalıplar", () => {
  for (const t of YES) assert.equal(remoteEligibility(t), "yes", t);
});
test("remoteEligibility: belirsiz", () => {
  for (const t of UNKNOWN) assert.equal(remoteEligibility(t), "unknown", t);
  assert.equal(remoteEligibility(null), "unknown");
});
test("remoteEligibility: kısıt açık izinden önce gelir", () => {
  assert.equal(remoteEligibility("US only. We are a worldwide company."), "no");
});
test("trEligibility: uzaktan değilse null; yalnız yabancı ülke konumu 'unknown', Türkiye 'yes', yersiz 'unknown'", () => {
  const g = (loc: string) => parseLocation(loc, "greenhouse:x");
  assert.equal(trEligibility("onsite", g("Berlin"), "Berlin"), null);
  assert.equal(trEligibility("remote", g("Remote - Berlin"), "Remote - Berlin"), "unknown");
  assert.equal(trEligibility("remote", g("Remote - Turkey"), "Remote - Turkey"), "yes");
  assert.equal(trEligibility("remote", g("Remote"), "Remote"), "unknown");
});
test("jobGeo: sütunlar", () => {
  const a = jobGeo({ location: "Remote - US", source: "greenhouse:x", remote: true, title: "Dev", description: "Must be located in the US." });
  assert.deepEqual([a.places, a.countryCodes, a.workMode, a.allTurkey, a.trEligible], [["US"], ["US"], "remote", false, "no"]);
  const b = jobGeo({ location: "İstanbul (Tümü) +80 il daha", source: "kariyer.net", remote: false });
  assert.deepEqual([b.places, b.countryCodes, b.workMode, b.allTurkey, b.trEligible], [["TR-34"], ["TR"], null, true, null]);
  const c = jobGeo({ location: "Remote", country: "Turkey", source: "lever:x", remote: true });
  assert.deepEqual([c.places, c.workMode, c.trEligible], [["TR"], "remote", "yes"]);
  const d = jobGeo({ location: null, source: "x", remote: true });
  assert.deepEqual([d.places, d.workMode, d.trEligible], [[], "remote", "unknown"]);
});
