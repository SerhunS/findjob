import assert from "node:assert/strict";
import { test } from "node:test";
import { buildCvDoc, chooseCvField, cvBlocks, detectLang } from "./cv-doc";

test("chooseCvField: ilanla kesişen ilk profil alanı; yoksa ilk alan; all_engineering genel CV", () => {
  assert.equal(chooseCvField(["frontend", "backend"], ["backend", "devops"]), "backend");
  assert.equal(chooseCvField(["frontend", "mobile"], ["devops"]), "frontend");
  assert.equal(chooseCvField(["frontend"], []), "frontend");
  assert.equal(chooseCvField(["all_engineering"], ["backend"]), "all_engineering");
  assert.equal(chooseCvField([], ["backend"]), "all_engineering");
});

test("detectLang: Türkçe ve İngilizce ilan", () => {
  assert.equal(detectLang("Yazılım geliştirici aranıyor. Deneyim ve takım çalışması için başvurun."), "tr");
  assert.equal(detectLang("We are looking for a backend engineer. You will work with the team on our API."), "en");
  assert.equal(detectLang("Backend Developer"), "tr"); // belirsizse Türkçe
});

import { SYNTH_FACTS, SYNTH_NAME } from "./fixtures/cv-synthetic";

test("buildCvDoc: şablon alanları; tarih 'Mon YYYY – Present'; bağlantılar protokolsüz iletişim satırında", () => {
  const cv = buildCvDoc({ name: SYNTH_NAME, facts: SYNTH_FACTS, field: "all_engineering" });
  assert.equal(cv.headline, "Software Engineer");
  assert.deepEqual(cv.contact, ["Bursa, Turkey", "+90 555 000 12 34", "defne.karaca@example.com", "linkedin.com/in/defne-karaca-example", "github.com/defnekaraca-example"]);
  assert.deepEqual(cv.links, ["LinkedIn: https://www.linkedin.com/in/defne-karaca-example", "GitHub: https://github.com/defnekaraca-example"]);
  assert.equal(cv.experience[0].dates, "Oct 2026 – Present");
  assert.equal(cv.experience[1].dates, "Apr 2026 – Jun 2026");
  assert.equal(cv.experience[0].location, "Remote (EU clients)");
  assert.deepEqual(cv.certifications, ["Network Associate (Example Cert) – Example Academy, 2026", "SQL (Basic & Advanced) – ExampleRank, 2025"]);
  assert.equal(cv.projects[0].tech, "Python, FastAPI, Wireshark, Docker");
  assert.equal(cv.languages, "Turkish (Native) | English (B2, Professional)");
  assert.deepEqual(cv.skills[0], { category: "Networking", items: cv.skills[0].items });
});

test("cvBlocks: bölüm sırası sabit, kullanıcı sırası korunur, boş bölümler atlanır, ilk giriş boşlukları", () => {
  const blocks = cvBlocks(buildCvDoc({ name: SYNTH_NAME, facts: SYNTH_FACTS, field: "backend" }));
  assert.deepEqual(blocks.filter((b) => b.t === "heading").map((b) => b.a), ["PROFESSIONAL SUMMARY", "PROFESSIONAL EXPERIENCE", "CORE SKILLS", "CERTIFICATIONS", "PROJECTS", "EDUCATION", "LANGUAGES"]);
  assert.deepEqual(blocks.filter((b) => b.t === "entry").slice(0, 4).map((b) => b.before), [20, 120, 120, 120]);
  assert.deepEqual(blocks.filter((b) => b.t === "project").map((b) => b.before), [20, 100, 100, 100]);
  assert.equal(blocks[0].a, SYNTH_NAME);
  const company = blocks.filter((b) => b.t === "entry").map((b) => b.a);
  assert.deepEqual(company.slice(0, 2), ["Kestrel Support Labs", "Municipal Data Office of Bursa"]);
  const min = cvBlocks(buildCvDoc({ name: "X", facts: [{ kind: "summary", data: { text: "Merhaba" } }], field: "all_engineering" }));
  assert.deepEqual(min.map((b) => b.t), ["name", "heading", "body"]);
});

test("başlık: kullanıcının başlığı önce, yoksa ilanın alan etiketi, o da yoksa boş", () => {
  const f = [{ kind: "summary", data: { text: "x" } }];
  assert.equal(buildCvDoc({ name: "X", facts: f, field: "backend" }).headline, "Backend");
  assert.equal(buildCvDoc({ name: "X", facts: f, field: "all_engineering" }).headline, "");
  assert.equal(buildCvDoc({ name: "X", facts: [...f, { kind: "contact", data: { headline: "QA Engineer" } }], field: "backend" }).headline, "QA Engineer");
});

test("deneyim teknolojileri: varsa son madde olarak 'Technologies: ...' çizilir, yoksa madde eklenmez", () => {
  const f = (tech: string[]) => [{ kind: "experience", data: { company: "X", title: "Dev", start: "2024-01", end: "", bullets: ["A"], tech } }];
  const bullets = (tech: string[]) => cvBlocks(buildCvDoc({ name: "A", facts: f(tech), field: "all_engineering" })).filter((b) => b.t === "bullet").map((b) => b.a);
  assert.deepEqual(bullets(["Kafka", "Redis"]), ["A", "Technologies: Kafka, Redis"]);
  assert.deepEqual(bullets([]), ["A"]);
});

test("cvParts: bölümler cv.order sırasında; boş bölümler atlanır; cvBlocks aynı sırayı düz listeler", async () => {
  const { cvParts, cvBlocks } = await import("./cv-doc");
  const { SYNTH_FACTS, SYNTH_NAME } = await import("./fixtures/cv-synthetic");
  const cv = { ...buildCvDoc({ name: SYNTH_NAME, facts: SYNTH_FACTS, field: "all_engineering" }), order: ["language", "project"] as never };
  const keys = cvParts(cv).sections.map((x) => x.key);
  assert.ok(keys.indexOf("language") < keys.indexOf("project") && keys.indexOf("project") < keys.indexOf("summary"));
  assert.deepEqual(cvBlocks(cv).filter((b) => b.t === "heading").length, keys.length);
  assert.equal(cvParts({ ...cv, projects: [] }).sections.some((x) => x.key === "project"), false);
});
