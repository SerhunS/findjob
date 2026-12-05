import assert from "node:assert/strict";
import { test } from "node:test";
import { AI_DAILY_LIMIT, istanbulDay, takeAiQuota } from "./ai-quota";

test("İstanbul günü UTC+3'e göre", () => {
  assert.equal(istanbulDay(new Date("2026-12-05T21:30:00Z")), "2026-12-06");
  assert.equal(istanbulDay(new Date("2026-12-05T20:59:00Z")), "2026-12-05");
});

test("günde 5 hak, sonra null; yeni gün sıfırlar", () => {
  const now = new Date("2026-12-06T10:00:00Z");
  let s: { day: string | null; count: number | null } = { day: null, count: null };
  for (let i = 1; i <= AI_DAILY_LIMIT; i++) {
    const n = takeAiQuota(s, now);
    assert.deepEqual(n, { day: "2026-12-06", count: i });
    s = n!;
  }
  assert.equal(takeAiQuota(s, now), null);
  assert.deepEqual(takeAiQuota(s, new Date("2026-12-06T21:00:00Z")), { day: "2026-12-07", count: 1 });
});
