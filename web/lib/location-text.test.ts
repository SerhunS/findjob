import assert from "node:assert/strict";
import { test } from "node:test";
import { shortLocation as s } from "./location-text";

const cases: [string | null, string][] = [
  [null, ""],
  ["", ""],
  ["İstanbul", "İstanbul"],
  ["İstanbul, Turkey", "İstanbul"],
  ["İstanbul(Avr.), Ankara, İzmir, Bursa", "İstanbul +3"],
  ["İstanbul; Ankara", "İstanbul +1"],
  ["Istanbul, Istanbul", "Istanbul"],
  ["Turkey", "Tüm Türkiye"],
  ["Türkiye", "Tüm Türkiye"],
  ["Tüm Türkiye", "Tüm Türkiye"],
  ["Remote", "Uzaktan"],
  ["Uzaktan", "Uzaktan"],
  ["Remote - Worldwide", "Uzaktan"],
  ["Anywhere", "Uzaktan"],
  ["Berlin, Germany", "Berlin"],
  ["Berlin | Remote", "Berlin +1"],
  ["Afyonkarahisar Merkez Organize Sanayi Bölgesi Mahallesi", "Afyonkarahisar Merkez O…"],
  ["Çanakkale, Edirne, Kırklareli, Tekirdağ, Balıkesir", "Çanakkale +4"],
  ["İstanbul(Asya) +80 il daha", "Tüm Türkiye"],
  ["İstanbul (Tümü) +80 il daha", "Tüm Türkiye"],
  ["İstanbul (Tümü) +5 il daha", "İstanbul +5"],
];
for (const [input, want] of cases) test(`shortLocation(${JSON.stringify(input)})`, () => assert.equal(s(input), want));

test("hiçbir çıktı 24 karakteri aşmaz", () => {
  for (const x of ["Aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa, B, C, D", "Çok Uzun Bir Şehir Adı Burada, Ankara"]) assert.ok(s(x).length <= 24, s(x));
});
