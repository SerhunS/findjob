import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { fetchKariyer } from "./kariyer";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const row = (i: number) => ({ id: i, title: `Yazılım ${i}`, jobUrl: `/is-ilani/${i}` });
function stub(rows: number) {
  let calls = 0;
  globalThis.fetch = (async () => {
    calls++;
    return Response.json({ data: { jobs: { items: Array.from({ length: rows }, (_, i) => row(calls * 10_000 + i)) } } });
  }) as typeof fetch;
  return () => calls;
}

test("kariyer.net: süre dolmuşsa hiç istek atılmaz ve tarama tamamlanmış sayılmaz", async () => {
  const calls = stub(2000);
  const r = await fetchKariyer(() => {}, Date.now() - 1);
  assert.equal(calls(), 0);
  assert.equal(r.complete, false);
  assert.equal(r.jobs.length, 0);
});

test("kariyer.net: süre sayfalar arasında dolarsa durur, yazılacak ilanlar korunur, complete=false", async () => {
  const calls = stub(2000); // tam sayfa: pano bitmedi
  const r = await fetchKariyer(() => {}, Date.now() + 500); // ilk sayfa sonrası bekleme (1,5 sn) süreyi aşar
  assert.equal(calls(), 1);
  assert.equal(r.complete, false);
  assert.equal(r.jobs.length, 2000);
});

test("kariyer.net: süre sınırı yokken kısa sayfa panonun sonudur (complete=true)", async () => {
  const calls = stub(5);
  const r = await fetchKariyer();
  assert.equal(calls(), 1);
  assert.equal(r.complete, true);
});
