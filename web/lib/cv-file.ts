// Yüklenen dosyadan düz metin: yalnızca bellekte, hiçbir yere yazılmaz. Tür, uzantıya değil ilk baytlara bakılarak belirlenir.
import { countSections, MAX_TEXT } from "./cv-extract";
import { looksBroken, pagesToText, type PdfItem } from "./pdf-layout";

export const MAX_FILE_BYTES = 5 * 1024 * 1024;

export function sniff(buf: Uint8Array): "pdf" | "docx" | null {
  const head = Buffer.from(buf.subarray(0, 8)).toString("latin1");
  if (head.startsWith("%PDF-")) return "pdf";
  // docx = zip (PK\x03\x04) ve içinde word/document.xml. shortcut: sıkıştırma bombası için yalnız 5 MB sınırı var.
  if (head.startsWith("PK\x03\x04") && Buffer.from(buf).includes("word/document.xml")) return "docx";
  return null;
}

export async function fileToText(buf: Uint8Array, type: "pdf" | "docx"): Promise<string> {
  let text: string;
  if (type === "pdf") {
    // Konuma göre okuma sırası (içerik akışı sırası Canva gibi araçlarda bölümleri karıştırır); bkz. lib/pdf-layout.ts.
    const { getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(buf));
    const pages: PdfItem[][] = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const tc = await (await pdf.getPage(n)).getTextContent();
      pages.push(
        tc.items.flatMap((it) => {
          if (!("str" in it) || !it.str.trim()) return [];
          const h = Math.abs(it.transform[3]) || it.height || 10;
          return [{ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width || it.str.length * h * 0.5, h }];
        }),
      );
    }
    text = pagesToText(pages);
  } else {
    const mammoth = await import("mammoth");
    // mammoth her paragrafı boş satırla ayırır; PDF gibi tek satır aralığına indir.
    text = (await mammoth.extractRawText({ buffer: Buffer.from(buf) })).value.replace(/\n\n/g, "\n");
  }
  return text.slice(0, MAX_TEXT + 1);
}

/** PDF'den okunan metin bozuk görünüyor mu (tek sözcüklü satırlar, hiç başlık yok)? Önizlemede uyarı için. */
export const pdfReadPoorly = (text: string) => looksBroken(text, countSections(text));
