// Tek renk kaynağı: renkler yalnız app/globals.css içindeki iki token setinden (açık/koyu) gelir.
// app/ ve components/ içinde sabit hex/rgb/hsl/oklch ve Tailwind palet renkleri (bg-black, text-white, bg-zinc-900 …) yasaktır.
// Bilinçli istisna: satıra `tokens-ok` yorumu ekle (ör. üçüncü taraf marka rengi).
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOTS = ["app", "components"];
const SKIP = new Set(["app/globals.css"]);
const PALETTE = "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const PROPS = "bg|text|border|ring|fill|stroke|from|to|via|divide|outline|decoration|shadow|accent|caret|placeholder|border-[xytblrse]|ring-offset";
const rules: [string, RegExp][] = [
  ["hex renk", /(?<![\w&/])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b(?![\w-])/],
  ["rgb/hsl/oklch", /\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb)\(/],
  ["tailwind palet", new RegExp(`\\b(?:${PROPS})-(?:black|white|(?:${PALETTE})-\\d{2,3})(?:/\\d+)?\\b`)],
];

function walk(dir: string, out: string[] = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(tsx?|css|mdx?)$/.test(n)) out.push(p);
  }
  return out;
}

let bad = 0;
for (const f of ROOTS.flatMap((r) => walk(r))) {
  if (SKIP.has(f)) continue;
  readFileSync(f, "utf8").split("\n").forEach((line, i) => {
    if (line.includes("tokens-ok")) return;
    for (const [name, re] of rules) {
      const m = re.exec(line);
      if (m) {
        bad++;
        console.error(`${f}:${i + 1}: ${name}: ${m[0]}`);
      }
    }
  });
}
if (bad) {
  console.error(`\n${bad} sabit renk bulundu. Token kullan (bg-bg, text-fg, bg-accent …) ya da globals.css'e token ekle.`);
  process.exit(1);
}
console.log("tokens:check — sabit renk yok");
