import assert from "node:assert/strict";
import { test } from "node:test";
import mammoth from "mammoth";
import { extractText } from "unpdf";
import { buildCvDoc } from "./cv-doc";
import { cvDocx, cvPdf } from "./cv-render";

const CV = buildCvDoc({
  name: "Şule Öğüt İpek",
  field: "backend",
  lang: "tr",
  facts: [
    { kind: "summary", data: { text: "Güvenilir servisler geliştiren mühendis." } },
    { kind: "experience", data: { company: "Çağrı Yazılım", title: "Geliştirici", start: "2022-06", end: "", bullets: ["Sınırlı bütçeyle ölçeklenebilir API yazdım ve günlük işleri hızlandırdım"] } },
  ],
});

test("PDF: geçerli başlık ve Türkçe karakterler metin olarak çıkarılabilir", async () => {
  const bytes = await cvPdf(CV);
  assert.equal(Buffer.from(bytes.subarray(0, 5)).toString("latin1"), "%PDF-");
  const { text } = await extractText(new Uint8Array(bytes), { mergePages: true });
  for (const w of ["Şule Öğüt İpek", "Çağrı Yazılım", "Deneyim", "ölçeklenebilir"]) assert.ok(text.includes(w), `${w} yok: ${text.slice(0, 200)}`);
});

test("PDF: uzun içerik birden çok sayfaya taşar", async () => {
  const long = buildCvDoc({ name: "A", field: "backend", lang: "en", facts: Array.from({ length: 40 }, (_, i) => ({ kind: "experience", data: { company: `Firma ${i}`, title: "Dev", start: "2020-01", end: "2021-01", bullets: ["Bir şey yaptım ".repeat(8)] } })) });
  const { totalPages } = await extractText(new Uint8Array(await cvPdf(long)));
  assert.ok(totalPages > 1);
});

test("DOCX: zip başlığı ve Türkçe metin", async () => {
  const buf = await cvDocx(CV);
  assert.equal(buf.subarray(0, 2).toString("latin1"), "PK");
  const { value } = await mammoth.extractRawText({ buffer: buf });
  for (const w of ["Şule Öğüt İpek", "Çağrı Yazılım", "Deneyim", "ölçeklenebilir"]) assert.ok(value.includes(w), `${w} yok`);
});
