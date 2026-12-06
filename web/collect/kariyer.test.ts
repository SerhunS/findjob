import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { parseKariyerDetail } from "./kariyer";

test("parseKariyerDetail: gerçek sayfa yapısı (jobPositionInformation / jobCandidateCriteria)", () => {
  const j = JSON.parse(readFileSync(join(__dirname, "fixtures", "kariyer-detail-real-4593502.json"), "utf8"));
  const d = parseKariyerDetail(j);
  assert.equal(d.levelRaw, "Uzman");
  assert.equal(d.experienceMin, null); // "Tecrübeli / Tecrübesiz" yıl bilgisi değil
  const e = parseKariyerDetail({ data: { jobPositionInformation: { positionLevelText: "Uzman Yardımcısı" }, jobCandidateCriteria: { experienceText: "En az 3 yıl tecrübeli" } } });
  assert.equal(e.levelRaw, "Uzman Yardımcısı");
  assert.equal(e.experienceMin, 3);
});
