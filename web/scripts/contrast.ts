// WCAG 2.x kontrast hesabı. Değerleri app/globals.css içindeki token bloklarından okur.
import { readFileSync } from "node:fs";
import { join } from "node:path";

const css = readFileSync(join(process.cwd(), "app/globals.css"), "utf8");

function block(selectorStart: string): Record<string, string> {
  const i = css.indexOf(selectorStart);
  if (i < 0) throw new Error("blok yok: " + selectorStart);
  const body = css.slice(css.indexOf("{", i) + 1, css.indexOf("}", i));
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) out[m[1]] = m[2];
  return out;
}

function lum(hex: string) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function ratio(a: string, b: string) {
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

// [ön, arka, eşik, açıklama]
const pairs: [string, string, number, string][] = [
  ["fg", "bg", 4.5, "Ana metin / sayfa"],
  ["fg", "surface", 4.5, "Ana metin / kart"],
  ["fg-muted", "bg", 4.5, "İkincil metin / sayfa"],
  ["fg-muted", "surface", 4.5, "İkincil metin / kart"],
  ["fg-muted", "surface-2", 4.5, "İkincil metin / hover zemini"],
  ["fg-subtle", "bg", 3, "Soluk büyük başlık / sayfa (yalnız büyük metin)"],
  ["primary-fg", "primary", 4.5, "Birincil buton metni"],
  ["accent-fg", "accent", 4.5, "Yeşil birincil düğme metni / yeşil zemin"],
  ["accent-text", "surface", 3, "Yeşil vurgu (odak halkası) / kart"],
  ["fg", "surface-2", 4.5, "Ana metin / hover zemini"],
  ["fg-subtle", "surface", 3, "Soluk metin / kart (yalnız büyük metin)"],
  ["accent-text", "bg", 3, "Odak halkası / sayfa (dolgu --accent dekoratiftir, bilgi taşımaz)"],
  ["control-border", "bg", 3, "Form kontrol kenarı / sayfa"],
  ["control-border", "surface", 3, "Form kontrol kenarı / kart"],
  ["ok", "bg", 4.5, "Başarı metni / sayfa"],
  ["warn", "bg", 4.5, "Uyarı metni / sayfa"],
  ["bad", "bg", 4.5, "Hata metni / sayfa"],
  ["bad", "surface", 4.5, "Hata metni / kart"],
  ["accent-text", "accent-soft", 4.5, "Yeşil hover metni / yeşil tonlu hap"],
  ["accent-text", "surface-2", 4.5, "Yeşil metin / etkin hap"],
  ["fg", "accent-soft", 4.5, "Ana metin / yeşil tonlu hap"],
  ["ok", "surface", 4.5, "Olumlu sayı / kart"],
  ["warn", "surface", 4.5, "Uyarı metni / kart"],
  ["link", "bg", 4.5, "Bağlantı metni / sayfa"],
  ["link", "surface", 4.5, "Bağlantı metni / kart"],
  ["accent-text", "bg", 4.5, "Yeşil metin / sayfa"],
  ["accent-text", "surface", 4.5, "Yeşil metin / kart"],
  ["accent-text", "accent-soft", 4.5, "Yeşil metin / yeşil tonlu hap"],
  ["warn", "surface-2", 4.5, "Uyarı metni / etkin hap"],
  ["rail-fg", "rail", 4.5, "Sol menü metni / menü zemini"],
  ["rail-muted", "rail", 4.5, "Sol menü soluk metin / menü zemini"],
  ["rail-fg", "rail-active", 4.5, "Sol menü etkin satır"],
  ["rail-muted", "rail-active", 4.5, "Sol menü soluk metin / etkin satır"],
  ["rail-hover-fg", "rail-hover", 4.5, "Sol menü hover metni"],
  ["check-fg", "check", 4.5, "İşaretli kutucuk tiki / zemini"],
  ["line-strong", "bg", 1.5, "Vurgulu kenar / sayfa (dekoratif, bilgi taşımaz)"],
];

const themes: [string, Record<string, string>][] = [
  ["Koyu tema (varsayılan)", block("\n:root,\n.dark {")],
  ["Açık tema", block("\n.light {")],
];
let fail = 0;
const lines: string[] = [];
for (const [name, t] of themes) {
  lines.push(`\n### ${name}\n`, "| Çift | Ön | Arka | Oran | Eşik | Sonuç |", "|---|---|---|---|---|---|");
  for (const [f, b, min, desc] of pairs) {
    const r = ratio(t[f], t[b]);
    const ok = r >= min;
    if (!ok) fail++;
    lines.push(`| ${desc} | \`${t[f]}\` | \`${t[b]}\` | ${r.toFixed(2)}:1 | ${min}:1 | ${ok ? "geçti" : "KALDI"} |`);
  }
}
console.log(lines.join("\n"));
if (fail) {
  console.error(`\n${fail} çift eşiğin altında`);
  process.exit(1);
}
