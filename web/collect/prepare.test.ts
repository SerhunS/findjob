import assert from "node:assert/strict";
import { test } from "node:test";
import type { RawJob } from "./normalize";
import { keepJob, prepareJob } from "./prepare";

const raw = (title: string, description: string | null = null): RawJob => ({
  source: "t", externalId: "1", url: "https://x", title, companyName: null, location: null, country: null, remote: null, description, postedAt: null,
});

test("teknik olmayan ilan düşer, mühendis stajyeri kalır", () => {
  assert.equal(keepJob(raw("Satış Temsilcisi")), false);
  assert.equal(keepJob(raw("Backend Developer")), true);
  assert.equal(keepJob(raw("Makine Mühendisi Stajyeri")), true);
  assert.equal(keepJob(raw("Makine Mühendisi")), false);
  assert.equal(keepJob(raw("Muhasebe Stajyeri")), false);
});

test("seviye ve alan hesaplanır", () => {
  const p = prepareJob(raw("Yazılım Mühendisi Stajyeri"));
  assert.equal(p.seniority, "intern");
  assert.deepEqual(p.fields, ["backend", "fullstack"]);
  const m = prepareJob(raw("Makine Mühendisi Stajyeri"));
  assert.equal(m.seniority, "intern");
  assert.deepEqual(m.fields, []);
  assert.equal(prepareJob(raw("Senior iOS Developer")).seniority, "senior");
});
