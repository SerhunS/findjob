import assert from "node:assert/strict";
import { test } from "node:test";
import { ageTR, isNewJob } from "./utils";

const NOW = new Date("2026-12-06T12:00:00Z");
const ago = (d: number) => new Date(NOW.getTime() - d * 86_400_000 - 1000);

test("ageTR: bugün, dün, gün, hafta, ay, yıl", () => {
  assert.equal(ageTR(ago(0), NOW), "bugün");
  assert.equal(ageTR(ago(1), NOW), "dün");
  assert.equal(ageTR(ago(2), NOW), "2 gün önce");
  assert.equal(ageTR(ago(21), NOW), "3 hafta önce");
  assert.equal(ageTR(ago(65), NOW), "2 ay önce");
  assert.equal(ageTR(ago(800), NOW), "2 yıl önce");
  assert.equal(ageTR(new Date(NOW.getTime() + 5000), NOW), "bugün"); // gelecek tarih
});

test("isNewJob: 7 günden yeni", () => {
  assert.equal(isNewJob(ago(6), NOW), true);
  assert.equal(isNewJob(ago(8), NOW), false);
});
