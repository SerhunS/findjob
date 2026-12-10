import assert from "node:assert/strict";
import { test } from "node:test";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { extractCvRules } from "./cv-extract";
import { fileToText, pdfReadPoorly } from "./cv-file";
import { findGutter, itemsToLines, looksBroken, pageToLines, type PdfItem } from "./pdf-layout";

const it = (str: string, x: number, y: number, w = str.length * 5, h = 10): PdfItem => ({ str, x, y, w, h });

test("satırlar y azalan, x artan sırayla kurulur; bölünmüş sözcük birleşir, sözcük arası boşluk korunur", () => {
  const lines = itemsToLines([it("world", 80, 700), it("Second", 50, 680), it("Hello", 50, 700.5), it("C", 50, 660, 5), it("ertificate", 55, 660), it("a", 50, 640), it("b", 70, 640)]);
  assert.deepEqual(lines, ["Hello world", "Second", "Certificate", "a b"]);
});

test("iki sütun: oluğu aşmayan parçalar sütun sütun, tam genişlik satır bandı böler", () => {
  const items = [it("NAME SURNAME", 50, 800, 400)];
  for (let k = 0; k < 4; k++) {
    items.push(it(`left${k}`, 50, 760 - k * 14), it(`right${k}`, 400, 760 - k * 14));
  }
  items.push(it("SUMMARY", 50, 600, 400));
  const lines = pageToLines(items);
  assert.deepEqual(lines, ["NAME SURNAME", "left0", "left1", "left2", "left3", "right0", "right1", "right2", "right3", "SUMMARY"]);
  assert.ok(findGutter(items));
});

test("tek sütunlu sayfada oluk aranmaz; sağa yaslı tarihler sütun sayılmaz", () => {
  const items: PdfItem[] = [];
  for (let k = 0; k < 10; k++) items.push(it(`A fairly long body line number ${k} of the page`, 50, 700 - k * 14, 400));
  items.push(it("2020", 480, 700, 20), it("2021", 480, 686, 20));
  assert.equal(findGutter(items), null);
  assert.equal(pageToLines(items)[0], "A fairly long body line number 0 of the page 2020");
});

test("looksBroken: çok tek sözcüklü satır ya da başlıksız uzun metin", () => {
  assert.equal(looksBroken(Array.from({ length: 30 }, (_, i) => `w${i}`).join("\n").padEnd(300, "x"), 3), true);
  const ok = Array.from({ length: 12 }, (_, i) => `this is line ${i} of a normal text`).join("\n");
  assert.equal(looksBroken(ok, 2), false);
  assert.equal(looksBroken(ok, 0), true);
  assert.equal(looksBroken("kısa", 0), false);
});

type Op = [text: string, x: number, y: number, size?: number];
async function pdf(ops: Op[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  for (const [text, x, y, size = 11] of ops) page.drawText(text, { x, y, size, font });
  return doc.save();
}

test("PDF: başlıklar gövdeden sonra çizilse de (Canva) konuma göre okunur, bölümler karışmaz", async () => {
  const ops: Op[] = [
    ["Ada Ornek", 50, 800, 18],
    ["ada@example.com | Istanbul, Turkey", 50, 784],
    ["Backend developer who enjoys building reliable web services and shipping carefully tested software every week.", 50, 760],
    ["Acme Software - Backend Developer", 50, 700],
    ["Jun 2022 - Present", 50, 686],
    ["- Built REST APIs with Node.js", 50, 672],
    ["Example University", 50, 600],
    ["Computer Engineering, BSc", 50, 586],
    ["2018 - 2022", 50, 572],
    ["Shop Tracker - TypeScript, Postgres", 50, 500],
    ["- Tracks prices across several online shops", 50, 486],
    ["Languages: TypeScript, Python", 50, 400],
    ["Databases: PostgreSQL", 50, 386],
    // başlıklar en sonda (içerik akışı sırası), konumları doğru
    ["SKILLS", 50, 414],
    ["PROJECTS", 50, 528],
    ["EDUCATION", 50, 628],
    ["EXPERIENCE", 50, 728],
  ];
  const text = await fileToText(await pdf(ops), "pdf");
  const lines = text.split("\n");
  assert.equal(lines[0], "Ada Ornek");
  assert.ok(lines.indexOf("EXPERIENCE") < lines.indexOf("EDUCATION") && lines.indexOf("EDUCATION") < lines.indexOf("PROJECTS") && lines.indexOf("PROJECTS") < lines.indexOf("SKILLS"));
  const drafts = extractCvRules(text);
  const kinds = drafts.map((d) => d.kind);
  assert.ok(kinds.includes("summary"), "başlıksız paragraf özet olur");
  assert.equal(drafts.filter((d) => d.kind === "project").length, 1);
  assert.match(String(drafts.find((d) => d.kind === "project")!.data.name), /Shop Tracker/);
  const sk = drafts.filter((d) => d.kind === "skill").flatMap((d) => d.data.items as string[]);
  assert.deepEqual(sk, ["TypeScript", "Python", "PostgreSQL"]);
  assert.equal(drafts.filter((d) => d.kind === "experience").length, 1);
  assert.equal(pdfReadPoorly(text), false);
});

test("PDF: iki sütunlu üst blok önce sol, sonra sağ sütun; bölünmüş sözcük birleşir", async () => {
  const ops: Op[] = [["Ada Ornek", 50, 800, 18]];
  ["ada@example.com", "Istanbul, Turkey", "Phone line", "Another left"].forEach((t, k) => ops.push([t, 50, 770 - k * 14]));
  ["github.com/adaornek", "linkedin.com/in/ada", "Right three", "Right four"].forEach((t, k) => ops.push([t, 400, 770 - k * 14]));
  ops.push(["C", 50, 600], ["ertificate", 50 + 7.3, 600]);
  const lines = (await fileToText(await pdf(ops), "pdf")).split("\n");
  // "Certificate" sol sütundadır: sağ sütundan önce gelir.
  assert.deepEqual(lines, ["Ada Ornek", "ada@example.com", "Istanbul, Turkey", "Phone line", "Another left", "Certificate", "github.com/adaornek", "linkedin.com/in/ada", "Right three", "Right four"]);
});

test("cv-extract: başlıksız özet, '...' süregelen tarih, '|' yapışık tarih", () => {
  const d = extractCvRules(
    ["Ada Ornek", "ada@example.com", "Backend developer who enjoys building reliable web services and shipping carefully tested", "software every week with a small team.", "Experience", "Acme - Developer", "Ekim 2026 - ...", "- Built things", "Certificates", "Scholarship|", "Achievement|17.11.2025"].join("\n"),
  );
  assert.match(String(d.find((x) => x.kind === "summary")?.data.text), /every week with a small team/);
  assert.equal(d.find((x) => x.kind === "experience")?.data.end, "");
  assert.equal(d.find((x) => x.kind === "experience")?.data.start, "2026-10");
  const certs = d.filter((x) => x.kind === "certificate").map((x) => x.data);
  assert.deepEqual(certs.map((c) => [c.name, c.issuer, c.date]), [["Scholarship", "", ""], ["Achievement", "", "2025-11"]]);
});

test("textLayerBroken: çok kısa ya da (cid:)/� dolu metin bozuk sayılır", async () => {
  const { textLayerBroken, pdfReadPoorly } = await import("./cv-file");
  assert.equal(textLayerBroken("Ali Veli"), true);
  assert.equal(textLayerBroken("(cid:12)(cid:45)(cid:7) ".repeat(20) + "Experience Education Skills"), true);
  assert.equal(textLayerBroken("���� ".repeat(10) + "Software engineer with Node.js experience at Acme"), true);
  const ok = "Ayşe Yılmaz\nExperience\nBackend Developer, Acme (2023 - 2024)\nBuilt REST APIs with Node.js and PostgreSQL\nEducation\nComputer Engineering, ODTÜ";
  assert.equal(textLayerBroken(ok), false);
  assert.equal(pdfReadPoorly("(cid:1)".repeat(50)), true);
});
