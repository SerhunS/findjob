import assert from "node:assert/strict";
import { test } from "node:test";
import { buildCvDoc, chooseCvField, detectLang } from "./cv-doc";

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

const FACTS = [
  { kind: "summary", data: { text: "Backend odaklı mühendis." } },
  { kind: "experience", data: { company: "Acme", title: "Geliştirici", start: "2022-06", end: "", bullets: ["API yazdım"] } },
  { kind: "skill", data: { category: "Diller", items: ["TypeScript", "Python"] } },
  { kind: "link", data: { label: "GitHub", url: "https://github.com/x" } },
];

test("buildCvDoc: yalnız gerçekler; ilan diline göre başlık; bağlantılar başlıkta", () => {
  const tr = buildCvDoc({ name: "Ada Yılmaz", facts: FACTS, field: "backend", lang: "tr" });
  assert.deepEqual(tr.sections.map((s) => s.title), ["Özet", "Deneyim", "Beceriler"]);
  assert.equal(tr.headline, "Backend");
  assert.deepEqual(tr.links, ["GitHub: https://github.com/x"]);
  assert.equal(tr.sections[1].items[0].sub, "06/2022 – Devam");
  const en = buildCvDoc({ name: "Ada", facts: FACTS, field: "all_engineering", lang: "en" });
  assert.deepEqual(en.sections.map((s) => s.title), ["Summary", "Experience", "Skills"]);
  assert.equal(en.headline, "");
  assert.equal(en.sections[1].items[0].sub, "06/2022 – Present");
  assert.equal(buildCvDoc({ name: "X", facts: [], field: "backend", lang: "tr" }).sections.length, 0);
});
