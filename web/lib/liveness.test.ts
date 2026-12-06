import assert from "node:assert/strict";
import { test } from "node:test";
import { liveFromAshby, liveFromLastSeen, liveFromStatus, liveUrl } from "./liveness";

test("liveFromStatus: 404/410 kapalı, 2xx açık, 5xx/429 belirsiz", () => {
  assert.deepEqual([404, 410, 200, 204, 500, 429, 403].map(liveFromStatus), ["closed", "closed", "open", "open", "unknown", "unknown", "unknown"]);
});

test("liveFromAshby: listede yok ya da isListed=false kapalı; bozuk gövde/hata belirsiz", () => {
  const body = JSON.stringify({ jobs: [{ id: "a1" }, { id: "b2", isListed: false }] });
  assert.equal(liveFromAshby(200, body, "a1"), "open");
  assert.equal(liveFromAshby(200, body, "b2"), "closed");
  assert.equal(liveFromAshby(200, body, "zz"), "closed");
  assert.equal(liveFromAshby(200, "<html>", "a1"), "unknown");
  assert.equal(liveFromAshby(200, "{}", "a1"), "unknown");
  assert.equal(liveFromAshby(503, body, "a1"), "unknown");
});

test("liveFromLastSeen: 14 gün eşiği", () => {
  const now = new Date("2026-12-06T00:00:00Z");
  assert.equal(liveFromLastSeen(new Date("2026-11-25T00:00:00Z"), now), "open");
  assert.equal(liveFromLastSeen(new Date("2026-11-20T00:00:00Z"), now), "closed");
});

test("liveUrl: yalnız ATS'ler, kaçırılmış yol", () => {
  assert.equal(liveUrl("greenhouse:acme", "123"), "https://boards-api.greenhouse.io/v1/boards/acme/jobs/123");
  assert.equal(liveUrl("lever:a/b", "x y"), "https://api.lever.co/v0/postings/a%2Fb/x%20y");
  assert.equal(liveUrl("ashby:acme", "1"), "https://api.ashbyhq.com/posting-api/job-board/acme");
  assert.equal(liveUrl("kariyer.net", "1"), null);
});
