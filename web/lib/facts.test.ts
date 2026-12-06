import assert from "node:assert/strict";
import { test } from "node:test";
import { completenessLine, factSummary, factToForm, parseFact } from "./facts";

test("deneyim: madde satırları listeye dönüşür", () => {
  const r = parseFact("experience", { company: "Acme", title: "Destek", start: "2024-01", end: "", bullets: "A\n\n B \r\nC" });
  assert.deepEqual(r, { data: { company: "Acme", location: "", title: "Destek", start: "2024-01", end: "", bullets: ["A", "B", "C"], tech: [] } });
});

test("zorunlu alan, ay biçimi ve tarih sırası", () => {
  assert.ok("error" in parseFact("experience", { company: "", title: "x", start: "2024-01" }));
  assert.ok("error" in parseFact("experience", { company: "a", title: "x", start: "2024-13" }));
  assert.ok("error" in parseFact("experience", { company: "a", title: "x", start: "2024-05", end: "2024-01" }));
});

test("bağlantı yalnız http(s)", () => {
  assert.ok("data" in parseFact("link", { label: "GitHub", url: "https://github.com/x" }));
  assert.ok("error" in parseFact("link", { label: "x", url: "javascript:alert(1)" }));
  assert.ok("error" in parseFact("link", { label: "x", url: "github.com/x" }));
});

test("beceriler virgülle ayrılır, sınırlar uygulanır", () => {
  assert.deepEqual(parseFact("skill", { category: "Diller", items: "Go, SQL,, TS" }), { data: { category: "Diller", items: ["Go", "SQL", "TS"] } });
  assert.ok("error" in parseFact("skill", { items: Array.from({ length: 31 }, (_, i) => i).join(",") }));
  assert.ok("error" in parseFact("summary", { text: "x".repeat(601) }));
});

test("bilinmeyen alanlar atılır; özet ve form gidiş-dönüş", () => {
  const r = parseFact("language", { name: "İngilizce", level: "B2", evil: "x" });
  assert.deepEqual(r, { data: { name: "İngilizce", level: "B2" } });
  assert.deepEqual(factSummary("experience", { company: "Acme", title: "Destek", start: "2024-01", end: "" }), { title: "Destek · Acme", sub: "2024-01 – devam" });
  assert.equal(factToForm("skill", { category: "A", items: ["x", "y"] }).items, "x, y");
});

test("eğitim: GPA ve ek bilgi isteğe bağlı; eski veri (yalnız note) yüklenir", () => {
  const r = parseFact("education", { school: "MCBÜ", degree: "Bilg. Müh.", gpa: "3.12/4", note: "Tam burslu, bölüm 3.sü" });
  assert.ok("data" in r && r.data.gpa === "3.12/4" && r.data.note === "Tam burslu, bölüm 3.sü");
  assert.ok("error" in parseFact("education", { school: "a", degree: "b", gpa: "x".repeat(21) }));
  const old = { school: "A", degree: "B", note: "3.0" };
  assert.equal(factToForm("education", old).gpa, "");
  assert.equal(factToForm("education", old).note, "3.0");
  assert.match(factSummary("education", { ...old, gpa: "3.12/4" }).sub, /GPA 3.12\/4/);
});

test("tamamlanma satırı", () => {
  assert.equal(completenessLine(["summary", "experience", "experience", "experience", "education"]), "Özet ✓ · Deneyim 3 · Eğitim 1 · Beceri 0");
  assert.equal(completenessLine([]), "Özet yok · Deneyim 0 · Eğitim 0 · Beceri 0");
});
