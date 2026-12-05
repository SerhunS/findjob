// CvDoc -> DOCX (kullanıcının şablonundan arındırılmış varlıklar doldurulur) ve PDF (pdf-lib, Liberation Sans = Arial ölçüleri).
// Şablon: assets/cv-template (kişisel metin yok; yalnızca stil/numaralandırma/ayarlar ve paragraf örnekleri).
import fontkit from "@pdf-lib/fontkit";
import JSZip from "jszip";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { cvBlocks, type Block, type CvDoc } from "./cv-doc";

// next.config.ts outputFileTracingIncludes bu iki klasörü sunucusuz pakete katar.
const ASSETS = path.join(process.cwd(), "assets");
export const PDF_MIME = "application/pdf";
export const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

// ---------- DOCX ----------
const TEMPLATE_FILES = ["[Content_Types].xml", "_rels/.rels", "docProps/app.xml", "word/styles.xml", "word/numbering.xml", "word/settings.xml", "word/fontTable.xml", "word/webSettings.xml", "word/theme/theme1.xml", "word/_rels/document.xml.rels"];
// XML 1.0'da geçersiz denetim karakterleri atılır; & < > kaçırılır.
const esc = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const tpl = (name: string) => readFile(path.join(ASSETS, "cv-template", name), "utf8");

export async function cvDocx(cv: CvDoc): Promise<Buffer> {
  const [head, tail, core, protos] = await Promise.all([tpl("word/document.head.xml"), tpl("word/document.tail.xml"), tpl("docProps/core.xml"), tpl("paragraphs.json").then((j) => JSON.parse(j) as Record<Block["t"], string>)]);
  const para = (b: Block) =>
    protos[b.t].replace(/\{\{(a|b|before)\}\}/g, (_, k: string) => (k === "a" ? esc(b.a) : k === "b" ? esc(b.b ?? "") : String(b.before ?? 20)));
  const zip = new JSZip();
  // Şablondan olduğu gibi: stiller, numaralandırma, ayarlar, tema.
  for (const f of TEMPLATE_FILES) zip.file(f, await tpl(f));
  zip.file("word/document.xml", head + cvBlocks(cv).map(para).join("") + tail);
  const title = esc(`${cv.name} - CV`);
  zip.file("docProps/core.xml", core.replace(/\{\{title\}\}/g, title).replace(/\{\{author\}\}/g, esc(cv.name)).replace(/\{\{date\}\}/g, new Date().toISOString().replace(/\.\d+Z$/, "Z")));
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

// ---------- PDF ----------
type Face = "r" | "b" | "i";
const FONT_FILES: Record<Face, string> = { r: "LiberationSans-Regular.ttf", b: "LiberationSans-Bold.ttf", i: "LiberationSans-Italic.ttf" };
const PT = 1 / 20; // twip -> pt
const W = 11906 * PT;
const H = 16838 * PT;
const ML = 850 * PT;
const MT = 720 * PT;
const CW = W - 2 * ML; // metin genişliği = sağ sekme konumu (10206 twip)
const LH = 2355 / 2048; // Liberation/Arial satır yüksekliği (hhea ascent+descent+lineGap)
const ASC = 0.94; // ascent 0,905 + üstte yarım-satır aralığı payı (LibreOffice ile ölçülen taban çizgisi)
const BULLET_X = 100 * PT;
const BULLET_TEXT = 300 * PT;

type Run = { text: string; face: Face };
type Line = { runs: Run[]; x: number; width: number; right?: Run };
type Para = { size: number; before: number; after: number; keepNext: boolean; border: boolean; bullet: boolean; lines: Line[] };
type Meas = (r: Run, size: number) => number;

/** Satır kırma fırsatları: boşluk dizisinden sonra ve harf arasındaki "-" sonrası (LibreOffice "/" sonrasında kırmaz). */
function chunks(runs: Run[]): Run[] {
  const out: Run[] = [];
  for (const r of runs) {
    let cur = "";
    const chars = [...r.text];
    chars.forEach((c, i) => {
      cur += c;
      const n = chars[i + 1];
      const spaceEnd = c === " " && n !== " ";
      const sepEnd = c === "-" && i > 0 && /[\p{L}\p{N}]/u.test(chars[i - 1]) && !!n && /\p{L}/u.test(n);
      if (spaceEnd || sepEnd) {
        out.push({ text: cur, face: r.face });
        cur = "";
      }
    });
    if (cur) out.push({ text: cur, face: r.face });
  }
  return out;
}

function wrap(runs: Run[], width: number, size: number, m: Meas, firstWidth = width): Run[][] {
  const lines: Run[][] = [];
  let cur: Run[] = [];
  let w = 0;
  let max = firstWidth;
  const trimmed = (r: Run) => m({ ...r, text: r.text.replace(/ +$/, "") }, size);
  const push = () => {
    lines.push(cur);
    cur = [];
    w = 0;
    max = width;
  };
  for (const c of chunks(runs)) {
    if (!cur.length && !c.text.trim()) continue; // satır başındaki boşluk
    const tw = trimmed(c);
    if (cur.length && w + tw > max) push();
    if (tw > max) {
      // shortcut: boşluksuz çok uzun sözcük (URL) karakter karakter bölünür; sözcük sınırı aranmaz.
      let piece = "";
      for (const ch of [...c.text]) {
        if (m({ face: c.face, text: piece + ch }, size) > max && piece) {
          cur.push({ face: c.face, text: piece });
          push();
          piece = "";
        }
        piece += ch;
      }
      if (piece) {
        cur.push({ face: c.face, text: piece });
        w = m({ face: c.face, text: piece }, size);
      }
      continue;
    }
    cur.push(c);
    w += m(c, size);
  }
  if (cur.length || !lines.length) lines.push(cur);
  return lines.map((l) => {
    const last = l[l.length - 1];
    return last ? [...l.slice(0, -1), { ...last, text: last.text.replace(/ +$/, "") }] : l;
  });
}

const lineW = (l: Run[], size: number, m: Meas) => l.reduce((s, r) => s + m(r, size), 0);

function layout(blocks: Block[], m: Meas): Para[] {
  const R = (text: string, face: Face = "r"): Run => ({ text, face });
  return blocks.map((b): Para => {
    const pad = { before: 0, after: 0, keepNext: false, border: false, bullet: false };
    const centered = (text: string, face: Face, size: number, o: Partial<Para>): Para => {
      const lines = wrap([R(text, face)], CW, size, m).map((runs) => ({ runs, x: ML + (CW - lineW(runs, size, m)) / 2, width: lineW(runs, size, m) }));
      return { size, ...pad, ...o, lines };
    };
    // Sol metin + sağa yaslı sekme metni: sol sığmazsa sarılır, sağ metin son satıra (sığmazsa kendi satırına) gider.
    const tabbed = (left: Run, right: Run, o: Partial<Para>): Para => {
      const size = 10;
      const rows = wrap([left], CW, size, m);
      const rw = right.text ? m(right, size) : 0;
      const last = rows[rows.length - 1];
      const lines: Line[] = rows.map((runs) => ({ runs, x: ML, width: lineW(runs, size, m) }));
      if (rw) {
        if (lineW(last, size, m) + rw + 4 <= CW) lines[lines.length - 1].right = right;
        else lines.push({ runs: [], x: ML, width: 0, right });
      }
      return { size, ...pad, keepNext: true, ...o, lines };
    };
    const flow = (runs: Run[], o: Partial<Para>, indent = 0): Para => ({ size: 10, ...pad, ...o, lines: wrap(runs, CW - indent, 10, m).map((r) => ({ runs: r, x: ML + indent, width: lineW(r, 10, m) })) });
    switch (b.t) {
      case "name":
        return centered(b.a, "b", 18, { after: 1 });
      case "headline":
        return centered(b.a, "b", 10.5, { after: 1 });
      case "contact":
        return centered(b.a, "r", 8, {});
      // after +1,75: kenarlık aralığı (1 pt) + kalınlığı (0,75 pt) paragraf yüksekliğine girer.
      case "heading":
        return centered(b.a, "b", 10, { before: 10, after: 4 + 1.75, keepNext: true, border: true });
      case "body":
        return flow([R(b.a)], {});
      case "entry":
        return tabbed(R(b.a, "b"), R(b.b ?? ""), { before: (b.before ?? 20) * PT });
      case "entryTitle":
        return tabbed(R(b.a, "i"), R(b.b ?? ""), {});
      case "project":
        return tabbed(R(b.a, "b"), R(b.b ?? "", "i"), { before: (b.before ?? 20) * PT });
      case "bullet":
        return flow([R(b.a)], { after: 2, bullet: true }, BULLET_TEXT);
      case "skill":
        return flow([R(b.a, "b"), R(b.b ?? "")], { after: 2.5 });
    }
  });
}

type Placed = { page: number; y: number; para: Para; from: number; to: number; first: boolean };

/** Sayfalara böler: keepNext zincirleri bir arada, kenarda tek satır bırakmama (en az 2 satır). */
function paginate(paras: Para[]): Placed[][] {
  const pages: Placed[][] = [[]];
  const bottom = H - MT;
  let y = MT;
  const lh = (p: Para) => p.size * LH;
  const newPage = () => {
    pages.push([]);
    y = MT;
  };
  const atTop = () => y === MT;
  for (let i = 0; i < paras.length; i++) {
    const p = paras[i];
    // keepNext zinciri: sonraki paragrafın ilk (en çok) 2 satırıyla birlikte sığmalı.
    if (p.keepNext && (i === 0 || !paras[i - 1].keepNext)) {
      let j = i;
      let need = 0;
      for (; j < paras.length && paras[j].keepNext; j++) need += paras[j].before + paras[j].lines.length * lh(paras[j]) + paras[j].after;
      if (j < paras.length) need += paras[j].before + Math.min(2, paras[j].lines.length) * lh(paras[j]);
      if (!atTop() && y + need > bottom) newPage();
    }
    // Paragraflar arası boşluk: sondaki "after" ve baştaki "before"in büyüğü (Word/LibreOffice); sayfa başında "before" uygulanmaz.
    if (i && !atTop()) y -= Math.min(paras[i - 1].after, p.before);
    let from = 0;
    while (from < p.lines.length) {
      const top = y + (from === 0 && !atTop() ? p.before : 0);
      const n = p.lines.length - from;
      let fit = Math.floor((bottom - top + 1e-6) / lh(p));
      if (fit < n) {
        // Bölünecekse: sayfada en az 2, sonrakinde en az 2 satır; olmuyorsa tümü sonraya.
        if (n - fit < 2) fit = n - 2;
        if (fit < 2 || (from === 0 && n < 4)) fit = 0;
      } else fit = n;
      if (fit <= 0) {
        if (atTop()) fit = Math.max(1, Math.min(n, Math.floor((bottom - top) / lh(p)))); // sonsuz döngüye karşı
        else {
          newPage();
          continue;
        }
      }
      pages[pages.length - 1].push({ page: pages.length - 1, y: top, para: p, from, to: from + fit, first: from === 0 });
      y = top + fit * lh(p);
      from += fit;
      if (from < p.lines.length) newPage();
    }
    y += p.after;
  }
  return pages;
}

let fontBytes: Promise<Buffer[]> | undefined;
const loadFonts = () => (fontBytes ??= Promise.all((Object.keys(FONT_FILES) as Face[]).map((f) => readFile(path.join(ASSETS, "fonts", FONT_FILES[f])))));

export const cvPdf = (cv: CvDoc) => blocksPdf(cvBlocks(cv), cv.name);

export async function blocksPdf(blocks: Block[], name: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(`${name} - CV`);
  pdf.setAuthor(name);
  const bytes = await loadFonts();
  const fonts = {} as Record<Face, PDFFont>;
  for (const [k, f] of (Object.keys(FONT_FILES) as Face[]).entries()) fonts[f] = await pdf.embedFont(bytes[k], { subset: true });
  const m: Meas = (r, size) => fonts[r.face].widthOfTextAtSize(r.text, size);
  const pages = paginate(layout(blocks, m));
  const black = rgb(0, 0, 0);
  pages.forEach((placed) => {
    const page: PDFPage = pdf.addPage([W, H]);
    for (const pl of placed) {
      const { para } = pl;
      const lh = para.size * LH;
      pl.para.lines.slice(pl.from, pl.to).forEach((line, k) => {
        const base = H - (pl.y + k * lh + ASC * para.size);
        let x = line.x;
        for (const r of line.runs) {
          if (r.text) page.drawText(r.text, { x, y: base, size: para.size, font: fonts[r.face], color: black });
          x += m(r, para.size);
        }
        if (line.right?.text) page.drawText(line.right.text, { x: ML + CW - m(line.right, para.size), y: base, size: para.size, font: fonts[line.right.face], color: black });
        if (para.bullet && pl.first && k === 0) page.drawText("•", { x: ML + BULLET_X, y: base, size: para.size, font: fonts.r, color: black });
      });
      if (para.border && pl.to === para.lines.length) {
        // Çizgi son satırın altından 1 pt aşağıda, 0,75 pt kalın (w:sz=6, w:space=1).
        const yy = H - (pl.y + (pl.to - pl.from) * lh + 1 + 0.375);
        page.drawLine({ start: { x: ML, y: yy }, end: { x: ML + CW, y: yy }, thickness: 0.75, color: black });
      }
    }
  });
  return pdf.save();
}
