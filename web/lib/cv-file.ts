// Yüklenen dosyadan düz metin: yalnızca bellekte, hiçbir yere yazılmaz. Tür, uzantıya değil ilk baytlara bakılarak belirlenir.
import { MAX_TEXT } from "./cv-extract";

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
    const { extractText } = await import("unpdf");
    text = (await extractText(new Uint8Array(buf), { mergePages: true })).text;
  } else {
    const mammoth = await import("mammoth");
    // mammoth her paragrafı boş satırla ayırır; PDF gibi tek satır aralığına indir.
    text = (await mammoth.extractRawText({ buffer: Buffer.from(buf) })).value.replace(/\n\n/g, "\n");
  }
  return text.slice(0, MAX_TEXT + 1);
}
