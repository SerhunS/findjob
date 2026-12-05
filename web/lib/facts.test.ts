import assert from "node:assert/strict";
import { test } from "node:test";
import { factSummary, factToForm, parseFact } from "./facts";

test("deneyim: madde satırları listeye dönüşür", () => {
  const r = parseFact("experience", { company: "Acme", title: "Destek", start: "2024-01", end: "", bullets: "A\n\n B \r\nC" });
  assert.deepEqual(r, { data: { company: "Acme", title: "Destek", start: "2024-01", end: "", bullets: ["A", "B", "C"] } });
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
