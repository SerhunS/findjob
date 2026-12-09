// PDF metin parçalarından (pdf.js öğeleri) okuma sırasında satırlar kurar. Canva gibi araçlar parçaları çizim sırasıyla yazar;
// bu yüzden içerik akışı sırası yerine konuma (y azalan, x artan) göre sıralanır.
export type PdfItem = { str: string; x: number; y: number; w: number; h: number };

const ROW_TOL = 0.4; // aynı satır: |Δy| < 0.4 × yazı boyu
const SPACE_GAP = 0.2; // parçalar arası boşluk > 0.2 × yazı boyu ise sözcük aralığı
const GUTTER_MIN = 1.5; // sütun arası en az 1.5 × medyan yazı boyu
const GUTTER_SIDE = 0.2; // her yanda en az %20 parça
const GUTTER_CROSS = 0.25; // oluğu aşan parça payı en çok %25 (tam genişlik başlıklar)

const norm = (s: string) => s.replace(/\s+/g, " ").trim();

/** Parçaları konuma göre satırlara böler ve her satırı x sırasıyla birleştirir. */
export function itemsToLines(items: PdfItem[]): string[] {
  const sorted = items.filter((i) => i.str.trim()).sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: PdfItem[][] = [];
  let ref: PdfItem | null = null;
  for (const it of sorted) {
    if (ref && Math.abs(ref.y - it.y) < ROW_TOL * Math.max(ref.h, it.h)) rows[rows.length - 1].push(it);
    else {
      rows.push([it]);
      ref = it;
    }
  }
  return rows.map(joinRow).filter(Boolean);
}

function joinRow(row: PdfItem[]): string {
  const r = [...row].sort((a, b) => a.x - b.x);
  let out = "";
  let end = -Infinity;
  for (const it of r) {
    if (out && it.x - end > SPACE_GAP * it.h && !/\s$/.test(out) && !/^\s/.test(it.str)) out += " ";
    out += it.str;
    end = it.x + it.w;
  }
  return norm(out);
}

/** Tüm parçalarda, yalnız birkaçının aştığı belirgin dikey oluk (x konumu) varsa döndürür. */
// shortcut: en çok bir oluk (iki sütun) aranır; üç sütunlu düzenler tek oluğa göre bölünür.
export function findGutter(items: PdfItem[]): number | null {
  const its = items.filter((i) => i.str.trim());
  if (its.length < 8) return null;
  const hs = its.map((i) => i.h).sort((a, b) => a - b);
  const minGap = GUTTER_MIN * hs[hs.length >> 1];
  const xs = [...new Set(its.flatMap((i) => [i.x, i.x + i.w]))].sort((a, b) => a - b);
  let best: { g: number; width: number } | null = null;
  for (let k = 0; k + 1 < xs.length; k++) {
    const lo = xs[k], hi = xs[k + 1];
    if (hi - lo < minGap) continue;
    const g = (lo + hi) / 2;
    const cross = its.filter((i) => i.x < g && i.x + i.w > g).length;
    if (cross > GUTTER_CROSS * its.length) continue;
    const left = its.filter((i) => i.x + i.w <= g).length;
    const right = its.filter((i) => i.x >= g).length;
    const side = Math.min(left, right);
    if (side < 3 || side < GUTTER_SIDE * (left + right) || (best && hi - lo <= best.width)) continue;
    best = { g, width: hi - lo };
  }
  return best?.g ?? null;
}

/** Bir sayfanın satırları. Oluk varsa her bant için önce sol, sonra sağ sütun; tam genişlik satırlar bandı böler. */
export function pageToLines(items: PdfItem[]): string[] {
  const g = findGutter(items);
  if (g === null) return itemsToLines(items);
  const sorted = items.filter((i) => i.str.trim()).sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: string[] = [];
  let left: PdfItem[] = [], right: PdfItem[] = [];
  const flush = () => {
    lines.push(...itemsToLines(left), ...itemsToLines(right));
    left = [];
    right = [];
  };
  // Oluğu aşan bir parçanın satırı tam genişliktir: bandı kapatır, kendi başına satır olur.
  const full = new Set<PdfItem>();
  for (const it of sorted) if (it.x < g && it.x + it.w > g) full.add(it);
  let i = 0;
  while (i < sorted.length) {
    let j = i + 1;
    while (j < sorted.length && Math.abs(sorted[i].y - sorted[j].y) < ROW_TOL * Math.max(sorted[i].h, sorted[j].h)) j++;
    const row = sorted.slice(i, j);
    if (row.some((r) => full.has(r))) {
      flush();
      lines.push(...itemsToLines(row));
    } else for (const r of row) (r.x + r.w <= g ? left : right).push(r);
    i = j;
  }
  flush();
  return lines;
}

/** Tüm sayfaların metni: sayfa sırasıyla, satırlar "\n" ile. */
export function pagesToText(pages: PdfItem[][]): string {
  return pages.map((p) => pageToLines(p).join("\n")).join("\n");
}

/** PDF okuması düzgün görünmüyor mu? Çok sayıda tek sözcüklü satır ya da hiç bölüm başlığı yok. */
export function looksBroken(text: string, sections: number): boolean {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length < 8 || text.length < 200) return false;
  const oneWord = lines.filter((l) => !/\s/.test(l)).length / lines.length;
  return oneWord > 0.4 || sections === 0;
}
