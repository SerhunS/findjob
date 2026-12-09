import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import JSZip from "jszip";
import mammoth from "mammoth";
import { PDFDocument } from "pdf-lib";
import { extractText } from "unpdf";
import { buildCvDoc } from "./cv-doc";
import { cvDocx, cvPdf } from "./cv-render";
import { SYNTH_FACTS, SYNTH_NAME } from "./fixtures/cv-synthetic";

const CV = buildCvDoc({ name: SYNTH_NAME, facts: SYNTH_FACTS, field: "all_engineering" });
const TPL = (f: string) => readFile(`assets/cv-template/${f}`, "utf8");

test("DOCX: şablonun stil/numaralandırma/ayar dosyaları bayt bayt aynı; tüm paragraf türleri var", async () => {
  const zip = await JSZip.loadAsync(await cvDocx(CV));
  for (const f of ["word/styles.xml", "word/numbering.xml", "word/settings.xml", "word/fontTable.xml", "word/theme/theme1.xml", "[Content_Types].xml"]) assert.equal(await zip.file(f)!.async("string"), await TPL(f), f);
  const xml = await zip.file("word/document.xml")!.async("string");
  assert.match(xml, /<w:sz w:val="36"\/>/); // ad 18 pt
  assert.match(xml, /<w:sz w:val="21"\/>/); // başlık 10,5 pt
  assert.match(xml, /<w:sz w:val="16"\/>/); // iletişim 8 pt
  assert.match(xml, /<w:pBdr><w:bottom w:val="single" w:sz="6"/); // bölüm başlığı çizgisi
  assert.match(xml, /<w:tab w:val="right" w:pos="10206"\/>/); // sağ sekme
  assert.match(xml, /<w:numId w:val="2"\/>/); // madde işareti
  assert.match(xml, /<w:spacing w:after="50"\/>/); // beceri satırı
  assert.match(xml, /<w:i\/><w:iCs\/>/); // italik pozisyon
  assert.equal((xml.match(/<w:pBdr>/g) ?? []).length, 7);
  assert.match(xml, /<w:pgSz w:w="11906" w:h="16838"\/><w:pgMar w:top="720" w:right="850" w:bottom="720" w:left="850"/);
  assert.ok(!xml.includes("{{"), "doldurulmamış yer tutucu kalmadı");
  const core = await zip.file("docProps/core.xml")!.async("string");
  assert.ok(core.includes(`<dc:creator>${SYNTH_NAME}</dc:creator>`) && !core.includes("{{"));
});

test("DOCX: XML kaçışı, geçersiz denetim karakterleri ve Türkçe harfler; Word metni okunur", async () => {
  const cv = buildCvDoc({
    name: "Şule Öğüt İpek",
    field: "backend",
    facts: [
      { kind: "summary", data: { text: 'R&D <b>"lead"</b> \u0001 ışığı çağırdı' } },
      { kind: "experience", data: { company: "Çağrı & Ortakları", location: "İzmir, Turkey", title: "Geliştirici", start: "2022-06", end: "", bullets: ["ŞĞÜİÖÇ şğüıöç ve A<B"] } },
    ],
  });
  const buf = await cvDocx(cv);
  const xml = await (await JSZip.loadAsync(buf)).file("word/document.xml")!.async("string");
  assert.ok(xml.includes("R&amp;D &lt;b&gt;\"lead\"&lt;/b&gt;  ışığı çağırdı"));
  assert.ok(!xml.includes("\u0001") && !xml.includes("<b>"));
  const { value } = await mammoth.extractRawText({ buffer: buf });
  for (const w of ["Şule Öğüt İpek", "Çağrı & Ortakları", "İzmir, Turkey", "Jun 2022 – Present", "ŞĞÜİÖÇ şğüıöç ve A<B", "PROFESSIONAL EXPERIENCE"]) assert.ok(value.includes(w), `${w} yok`);
});

test("PDF: A4, Liberation Sans gömülü, sentetik profil 2 sayfa; Türkçe metin çıkarılabilir", async () => {
  const bytes = await cvPdf(CV);
  const doc = await PDFDocument.load(bytes);
  assert.equal(doc.getPageCount(), 2);
  const { width, height } = doc.getPage(0).getSize();
  assert.ok(Math.abs(width - 595.3) < 0.1 && Math.abs(height - 841.9) < 0.1);
  // Yazı tipi tanımlayıcıları: ad Liberation Sans ve TrueType dosyası gömülü (FontFile2).
  const descs = doc.context.enumerateIndirectObjects().map(([, o]) => String(o)).filter((o) => o.includes("/Type /FontDescriptor"));
  assert.ok(descs.length >= 3 && descs.every((d) => d.includes("LiberationSans") && d.includes("/FontFile2")), descs.join("\n"));
  const { text } = await extractText(new Uint8Array(bytes), { mergePages: true });
  for (const w of ["PROFESSIONAL SUMMARY", "CORE SKILLS", "LANGUAGES", "Turkish (Native) | English (B2, Professional)", "Bursa, Turkey | +90 555 000 12 34"]) assert.ok(text.includes(w), `${w} yok`);
  const tr = await cvPdf(buildCvDoc({ name: "Şule Öğüt İpek", field: "backend", facts: [{ kind: "summary", data: { text: "ığüşöç İĞÜŞÖÇ" } }] }));
  const t2 = (await extractText(new Uint8Array(tr), { mergePages: true })).text;
  assert.ok(t2.includes("Şule Öğüt İpek") && t2.includes("ığüşöç İĞÜŞÖÇ"));
  assert.equal((await PDFDocument.load(tr)).getPageCount(), 1);
});

test("PDF: başlık sonraki içerikle birlikte taşınır; çok uzun sözcük taşmaz; 3+ sayfa çalışır", async () => {
  const many = Array.from({ length: 30 }, (_, i) => ({ kind: "experience", data: { company: `Firma ${i}`, title: "Dev", start: "2020-01", end: "2021-01", bullets: ["Bir şey yaptım ve çok uzun cümle kurdum ".repeat(6), "https://example.com/" + "x".repeat(200)] } }));
  const bytes = await cvPdf(buildCvDoc({ name: "A", field: "backend", facts: many }));
  const doc = await PDFDocument.load(bytes);
  assert.ok(doc.getPageCount() >= 3);
  const { text } = await extractText(new Uint8Array(bytes), { mergePages: false });
  // Her sayfa bir bölüm başlığı ya da girişle başlar; sayfada yalnız "PROFESSIONAL EXPERIENCE" başlığı kalmaz.
  assert.ok(!text.some((p) => p.trim().endsWith("PROFESSIONAL EXPERIENCE")));
});

test("bölüm sırası (cv.order): PDF ve Word paragrafları o sırayla; sıra yoksa şablon sırası", async () => {
  const base = buildCvDoc({ name: SYNTH_NAME, facts: SYNTH_FACTS, field: "all_engineering" });
  const custom = { ...base, order: ["project", "education", "experience"] as typeof base.order, customOrder: true };
  const pos = (t: string) => ["PROJECTS", "EDUCATION", "PROFESSIONAL EXPERIENCE"].map((h) => t.indexOf(h));
  const sorted = (a: number[]) => a.every((x, i) => x >= 0 && (!i || x > a[i - 1]));
  const word = (await mammoth.extractRawText({ buffer: await cvDocx(custom) })).value;
  assert.ok(sorted(pos(word)), `Word: ${pos(word)}`);
  const pdf = (await extractText(new Uint8Array(await cvPdf(custom)), { mergePages: true })).text;
  assert.ok(sorted(pos(pdf)), `PDF: ${pos(pdf)}`);
  const def = (await mammoth.extractRawText({ buffer: await cvDocx(base) })).value;
  assert.ok(!sorted(pos(def)), "varsayılan sıra değişmemeli");
});
