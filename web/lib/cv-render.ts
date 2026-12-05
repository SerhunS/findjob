// CvDoc -> PDF (pdf-lib, Geist TTF gömülü: ş ğ ı İ ö ü ç çıkar) ve Word (docx). Tek sütun, ATS dostu.
import fontkit from "@pdf-lib/fontkit";
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, rgb, type PDFFont } from "pdf-lib";
import type { CvDoc } from "./cv-doc";

// next.config.ts outputFileTracingIncludes bu iki dosyayı sunucusuz pakete katar.
const FONT_DIR = path.join(process.cwd(), "node_modules/geist/dist/fonts/geist-sans");
export const PDF_MIME = "application/pdf";
export const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const w of para.split(/\s+/).filter(Boolean)) {
      const t = line ? `${line} ${w}` : w;
      if (line && font.widthOfTextAtSize(t, size) > width) {
        out.push(line);
        line = w;
      } else line = t;
    }
    out.push(line);
  }
  return out;
}

export async function cvPdf(cv: CvDoc): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(`${cv.name} – CV`);
  pdf.setAuthor(cv.name);
  const [reg, bold] = await Promise.all([readFile(path.join(FONT_DIR, "Geist-Regular.ttf")), readFile(path.join(FONT_DIR, "Geist-Bold.ttf"))]);
  const [R, B] = [await pdf.embedFont(reg, { subset: true }), await pdf.embedFont(bold, { subset: true })];
  const [W, H, M] = [595.28, 841.89, 54];
  const maxW = W - 2 * M;
  const ink = rgb(0.07, 0.07, 0.07);
  const grey = rgb(0.35, 0.35, 0.35);
  let page = pdf.addPage([W, H]);
  let y = H - M;
  const line = (t: string, font: PDFFont, size: number, o: { color?: ReturnType<typeof rgb>; indent?: number; gap?: number } = {}) => {
    const x = M + (o.indent ?? 0);
    for (const l of wrap(t, font, size, maxW - (o.indent ?? 0))) {
      if (y - size < M) {
        page = pdf.addPage([W, H]);
        y = H - M;
      }
      if (l) page.drawText(l, { x, y: y - size, size, font, color: o.color ?? ink });
      y -= size * 1.35;
    }
    y -= o.gap ?? 0;
  };
  line(cv.name, B, 20, { gap: 2 });
  if (cv.headline) line(cv.headline, R, 11, { color: grey });
  for (const l of cv.links) line(l, R, 9.5, { color: grey });
  y -= 8;
  for (const sec of cv.sections) {
    y -= 6;
    line(sec.title, B, 11.5, { gap: 1 });
    page.drawLine({ start: { x: M, y: y + 3 }, end: { x: W - M, y: y + 3 }, thickness: 0.6, color: grey });
    y -= 4;
    for (const it of sec.items) {
      if (it.head) line(it.head, B, 10.5);
      if (it.sub) line(it.sub, R, 9.5, { color: grey });
      if (it.text) line(it.text, R, 10);
      for (const b of it.bullets ?? []) line(`•  ${b}`, R, 10, { indent: 10 });
      y -= 5;
    }
  }
  return pdf.save();
}

export async function cvDocx(cv: CvDoc): Promise<Buffer> {
  const run = (text: string, o: { bold?: boolean; size?: number; color?: string } = {}) => new TextRun({ text, font: "Arial", bold: o.bold, size: (o.size ?? 10) * 2, color: o.color });
  const body: Paragraph[] = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [run(cv.name, { bold: true, size: 20 })] }),
    ...(cv.headline ? [new Paragraph({ children: [run(cv.headline, { size: 11, color: "595959" })] })] : []),
    ...cv.links.map((l) => new Paragraph({ children: [run(l, { size: 9.5, color: "595959" })] })),
  ];
  for (const sec of cv.sections) {
    body.push(new Paragraph({ heading: HeadingLevel.HEADING_2, spacing: { before: 240, after: 80 }, border: { bottom: { style: "single", size: 4, color: "808080", space: 1 } }, children: [run(sec.title, { bold: true, size: 11.5 })] }));
    for (const it of sec.items) {
      if (it.head) body.push(new Paragraph({ keepNext: true, children: [run(it.head, { bold: true, size: 10.5 })] }));
      if (it.sub) body.push(new Paragraph({ children: [run(it.sub, { size: 9.5, color: "595959" })] }));
      if (it.text) body.push(new Paragraph({ children: [run(it.text)] }));
      for (const b of it.bullets ?? []) body.push(new Paragraph({ bullet: { level: 0 }, children: [run(b)] }));
      body.push(new Paragraph({ spacing: { after: 60 }, children: [] }));
    }
  }
  const doc = new Document({
    title: `${cv.name} – CV`,
    creator: cv.name,
    sections: [{ properties: { page: { margin: { top: 1080, bottom: 1080, left: 1080, right: 1080 } } }, children: body }],
  });
  return Packer.toBuffer(doc);
}
