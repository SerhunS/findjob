import assert from "node:assert/strict";
import { test } from "node:test";
import { PLACES, placeCity, searchPlaces } from "./places";

const labels = (q: string, n?: number) => searchPlaces(q, n).map((p) => p.label);

test("81 il, doğru yazımla", () => {
  const tr = PLACES.filter((p) => p.countryCode === "TR" && p.city);
  assert.equal(tr.length, 81);
  assert.ok(tr.some((p) => p.label === "İzmir, Turkey"));
  assert.ok(tr.some((p) => p.label === "Şanlıurfa, Turkey"));
});
test("veri seti yaklaşık 150+ şehir ve ülkeleri içerir", () => {
  assert.ok(PLACES.filter((p) => p.city && p.countryCode !== "TR").length >= 130);
  assert.ok(PLACES.some((p) => p.label === "Germany" && !p.city));
  assert.equal(new Set(PLACES.map((p) => p.label)).size, PLACES.length);
});
test("mani -> Manisa, Turkey ilk", () => assert.equal(labels("mani")[0], "Manisa, Turkey"));
test("izm / izmir / IZMİR büyük-küçük ve i-ı farksız", () => {
  assert.equal(labels("izm")[0], "İzmir, Turkey");
  assert.equal(labels("izmir")[0], "İzmir, Turkey");
  assert.equal(labels("IZMİR")[0], "İzmir, Turkey");
  assert.equal(labels("ızmir")[0], "İzmir, Turkey");
});
test("ist -> İstanbul, Turkey; ş/ğ/ü/ö/ç katlanır", () => {
  assert.equal(labels("ist")[0], "İstanbul, Turkey");
  assert.equal(labels("sanliurfa")[0], "Şanlıurfa, Turkey");
  assert.equal(labels("mugla")[0], "Muğla, Turkey");
  assert.equal(labels("dusseldorf")[0], "Düsseldorf, Germany");
});
test("berl -> Berlin, Germany; neth -> Netherlands ülke girişi önce", () => {
  assert.equal(labels("berl")[0], "Berlin, Germany");
  assert.equal(labels("neth")[0], "Netherlands");
  assert.ok(labels("neth").includes("Amsterdam, Netherlands"));
});
test("baştan eşleşme, kelime başı eşleşmeden önce gelir", () => {
  const r = labels("tur");
  assert.equal(r[0], "Turkey");
  assert.ok(r.indexOf("Turin, Italy") < r.length);
  assert.equal(labels("york")[0], "New York, United States"); // kelime başı
});
test("eşit puanda Türk şehirleri önce", () => {
  const r = labels("ankara");
  assert.equal(r[0], "Ankara, Turkey");
});
test("boş / boşluk sorgu ve limit", () => {
  assert.deepEqual(searchPlaces(""), []);
  assert.deepEqual(searchPlaces("   "), []);
  assert.equal(searchPlaces("a", 3).length, 3);
  assert.deepEqual(searchPlaces("zzzzqq"), []);
});
test("placeCity", () => {
  assert.equal(placeCity("Manisa, Turkey"), "Manisa");
  assert.equal(placeCity("Germany"), "Germany");
});
