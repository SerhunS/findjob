import assert from "node:assert/strict";
import { test } from "node:test";
import { checkCode, expiresOn, hashCode, MAX_ATTEMPTS, newCode, nextSendWindow, parseEduEmail, studentStatus } from "./student";

test("yalnız .edu.tr; küçük harf ve kırpma", () => {
  assert.deepEqual(parseEduEmail("  Ayse@Ogr.CBU.edu.tr "), { ok: true, email: "ayse@ogr.cbu.edu.tr" });
  for (const bad of ["a@gmail.com", "a@mit.edu", "a@edu.tr", "a@x.edu.tr.com", "a@@x.edu.tr", "x.edu.tr", "a b@x.edu.tr", "a@evil-edu.tr", ""]) {
    const r = parseEduEmail(bad);
    assert.equal(r.ok, false, bad);
    if (!r.ok) assert.equal(r.error, "Okul e-postan .edu.tr ile bitmeli");
  }
});

test("kod 6 haneli; hash kullanıcıya bağlı", () => {
  assert.match(newCode(), /^\d{6}$/);
  assert.equal(hashCode("123456", "u1").length, 64);
  assert.notEqual(hashCode("123456", "u1"), hashCode("123456", "u2"));
});

test("checkCode: doğru, yanlış, süre, kilit, yok", () => {
  const now = new Date("2026-12-06T10:00:00Z");
  const row = { codeHash: hashCode("123456", "u1"), expiresAt: new Date(now.getTime() + 60_000), attempts: 0 };
  assert.equal(checkCode(row, " 123456 ", "u1", now), "ok");
  assert.equal(checkCode(row, "000000", "u1", now), "wrong");
  assert.equal(checkCode(row, "123456", "u2", now), "wrong");
  assert.equal(checkCode({ ...row, expiresAt: new Date(now.getTime() - 1) }, "123456", "u1", now), "expired");
  assert.equal(checkCode({ ...row, attempts: MAX_ATTEMPTS }, "123456", "u1", now), "locked");
  assert.equal(checkCode({ ...row, attempts: MAX_ATTEMPTS - 1 }, "123456", "u1", now), "ok");
  assert.equal(checkCode(null, "123456", "u1", now), "none");
  assert.equal(checkCode({ ...row, codeHash: null }, "123456", "u1", now), "none");
});

test("saatte 3 gönderim; pencere dolunca sıfırlanır", () => {
  const t0 = new Date("2026-12-06T10:00:00Z");
  let w = { sendCount: 0, windowStart: null as Date | null };
  for (let i = 1; i <= 3; i++) {
    const r = nextSendWindow(w, new Date(t0.getTime() + i * 60_000));
    assert.equal(r.allowed, true);
    w = r;
  }
  assert.equal(nextSendWindow(w, new Date(t0.getTime() + 10 * 60_000)).allowed, false);
  const later = nextSendWindow(w, new Date(t0.getTime() + 61 * 60_000 + 60_000));
  assert.equal(later.allowed, true);
  assert.equal(later.sendCount, 1);
});

test("doğrulama 1 yıl geçerli", () => {
  const v = new Date("2026-12-06T10:00:00Z");
  assert.equal(expiresOn(v).toISOString(), "2027-12-06T10:00:00.000Z");
  assert.equal(studentStatus(v, new Date("2027-12-05T10:00:00Z")), "verified");
  assert.equal(studentStatus(v, new Date("2027-12-06T10:00:01Z")), "expired");
  assert.equal(studentStatus(null), "none");
});
