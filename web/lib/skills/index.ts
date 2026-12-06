// Beceri sözlüğü: lib/skills/*.json. Her terim: görünen ad, TR/EN eşanlamlı ve kısaltmalar, sektör anahtarı.
// Yeni meslek eklemek: yeni bir <sektör>.json dosyası yazıp aşağıdaki SECTOR_FILES'a eklemek yeter.
import engineering from "./engineering.json";
import it from "./it.json";
import { sameWord, tokenize } from "../tokens";

/**
 * nameIsAlias=false: ad tek başına belirsiz ("Go", "C", "R"); yalnızca aliases eşleşir.
 * kind="concept": genel kavram/uygulama alanı ("Code Review", "Cybersecurity"); varsayılan "tech" (dil, çatı, araç, platform).
 * cased=true: tek sözcüklü yazımlar sıradan sözcükle çakışır ("Spark", "Chef", "Swift"); metinde büyük harfle yazılmış olmalı.
 */
export type SkillTerm = { name: string; aliases: string[]; sector: string; nameIsAlias?: boolean; kind?: "tech" | "concept"; cased?: boolean };
const SECTOR_FILES = [it, engineering] as SkillTerm[][]; // JSON "kind" alanı string çıkarılır

/** Terimi bulduran yazımlar (ad dahil, nameIsAlias=false hariç). */
export const phrasesOf = (t: SkillTerm): string[] => [...new Set([...(t.nameIsAlias === false ? [] : [t.name]), ...t.aliases])];

export const SKILLS: readonly SkillTerm[] = SECTOR_FILES.flat();

// ≤3 harfli tek sözcüklü kısaltmalar ("ml", "ai", "pos", "ha") sıradan sözcüklerle çakışır: metinde BÜYÜK harfle yazılmalı. Küçük yazımı yaygın olanlar serbest.
const LOWER_OK = new Set(["sql", "css", "php", "git", "npm", "aws", "gcp", "js", "vue", "api", "dbt", "cpp", "jee", "drf", "dns", "vpn"]);
type Need = "upper" | "cap" | null;
type Phrase = { tokens: string[]; id: number; need: Need };
const needOf = (tokens: string[], t: SkillTerm): Need =>
  tokens.length !== 1 ? null : /^[a-z]{1,3}$/.test(tokens[0]) && !LOWER_OK.has(tokens[0]) ? "upper" : t.cased ? "cap" : null;
const byFirst = new Map<string, Phrase[]>();
for (const [id, t] of SKILLS.entries()) {
  for (const a of phrasesOf(t)) {
    const tokens = tokenize(a);
    if (!tokens.length) continue;
    const list = byFirst.get(tokens[0]) ?? [];
    list.push({ tokens, id, need: needOf(tokens, t) });
    byFirst.set(tokens[0], list);
  }
}
for (const l of byFirst.values()) l.sort((a, b) => b.tokens.length - a.tokens.length); // en uzun öbek önce

/** Belirteç -> aday öbekler; tam eşleşme yoksa Türkçe ek atılmış kök denenir ("kubernetesi" -> "kubernetes"). */
function candidates(tok: string): Phrase[] | undefined {
  const hit = byFirst.get(tok);
  if (hit) return hit;
  for (let k = 1; k <= 6 && tok.length - k >= 5; k++) {
    const l = byFirst.get(tok.slice(0, -k));
    if (l && sameWord(tok, tok.slice(0, -k))) return l;
  }
  return undefined;
}

/** Ham metindeki sözcüklerin yazım biçimi: normlanmış sözcük -> bit 1 (baş harf büyük) | 2 (tamamı büyük ya da "iOS" gibi küçük başlayıp büyük harf içeren). */
function caseFlags(text: string): Map<string, number> {
  const m = new Map<string, number>();
  for (const w of text.match(/[\p{L}\p{N}]+/gu) ?? []) {
    const k = tokenize(w)[0];
    if (!k) continue;
    const f = (/^\p{Lu}/u.test(w) ? 1 : 0) | (w.length > 1 && ((w === w.toUpperCase() && /\p{L}/u.test(w)) || /^\p{Ll}.*\p{Lu}/u.test(w)) ? 2 : 0);
    m.set(k, (m.get(k) ?? 0) | f);
  }
  return m;
}

/**
 * Metindeki beceri kimlikleri (SKILLS dizin numarası), ilk görülme sırasıyla, tekil. En uzun eşleşme kazanır ("node js" -> Node.js, "js" -> JavaScript sayılmaz).
 * Kısa kısaltma ve `cased` terimler yazım biçimi koşulunu sağlamalı; `loose` (beceri listesi öğeleri gibi açıkça beceri olan kısa metin) bu koşulu kapatır.
 */
export function findSkills(text: string, opts: { loose?: boolean } = {}): number[] {
  const toks = tokenize(text);
  const out = new Set<number>();
  let caps: Map<string, number> | undefined;
  const allowed = (p: Phrase, tok: string) => {
    if (!p.need || opts.loose) return true;
    caps ??= caseFlags(text);
    const f = caps.get(tok) ?? 0;
    return p.need === "upper" ? (f & 2) !== 0 : (f & 3) !== 0;
  };
  for (let i = 0; i < toks.length; ) {
    const cs = candidates(toks[i]);
    const m = cs?.find((p) => p.tokens.every((w, k) => i + k < toks.length && (k === 0 || sameWord(toks[i + k], w))) && allowed(p, toks[i]));
    if (m) {
      out.add(m.id);
      i += m.tokens.length;
    } else i++;
  }
  // shortcut: "Go" tek başına belirsiz; yalnız dil bağlamında ("tooling in Go", "Java, Python or Go") ve büyük harfle yazılmışsa sayılır.
  if (GO_ID >= 0 && GO_CTX.test(text)) out.add(GO_ID);
  return [...out];
}

const GO_ID = SKILLS.findIndex((t) => t.name === "Go");
const GO_CTX = /(?:\b(?:in|with|and|or|using|plus)\s+|[,/]\s*)Go\b(?![-\s]+(?:to|live|ahead|back|through|beyond|the|a|an|for|forward|on|and see)\b)(?!-)/;

export const skillName = (id: number): string => SKILLS[id].name;

/** Genel kavram mı (Code Review, Cybersecurity ...)? Kavramlar yalnız açık bir istek cümlesinde sayılır; teknolojiler (dil, çatı, araç) her yerde. */
export const isConcept = (id: number): boolean => SKILLS[id].kind === "concept";
