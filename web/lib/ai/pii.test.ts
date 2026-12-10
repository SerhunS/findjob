import { test } from "node:test";
import assert from "node:assert/strict";
import { maskPii, unmaskPii } from "./pii";

const CV = `Ayşe Yılmaz
ayse.yilmaz@example.com | +90 532 123 45 67 | 0(212) 555 12 34 | linkedin.com/in/ayse-yilmaz | https://github.com/ayseyilmaz
TC: 10000000146
Experience 2019 - 2023, 2021-2024. Reduced latency by 35% for 12000000 users. Project: https://acme.example/app
ayse.yilmaz@example.com`;

test("maskPii: e-posta, telefon, TCKN, profil adresi gizlenir; yıl, sayı, firma adresi kalır", () => {
  const { text, map } = maskPii(CV);
  assert.ok(!/example\.com|532|555 12|ayse-yilmaz|ayseyilmaz|10000000146/.test(text), text);
  assert.match(text, /\[EPOSTA_1\] \| \[TEL_\d\] \| \[TEL_\d\] \| \[PROFIL_\d\] \| \[PROFIL_\d\]/);
  assert.match(text, /2019 - 2023, 2021-2024/);
  assert.match(text, /12000000 users/);
  assert.match(text, /https:\/\/acme\.example\/app/);
  assert.equal(text.match(/\[EPOSTA_1\]/g)?.length, 2); // aynı değer aynı yer tutucu
  assert.equal(map.get("[EPOSTA_1]"), "ayse.yilmaz@example.com");
});

test("unmaskPii: iç içe çıktıdaki yer tutucular geri açılır, bilinmeyen dokunulmaz", () => {
  const { map } = maskPii("a@b.co 05321234567");
  const out = unmaskPii({ items: [{ data: { email: "[EPOSTA_1]", note: "ara [TEL_2] ya da [TEL_9]" } }], n: 3 }, map);
  assert.deepEqual(out, { items: [{ data: { email: "a@b.co", note: "ara 05321234567 ya da [TEL_9]" } }], n: 3 });
});
