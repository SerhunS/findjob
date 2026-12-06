// Beceri sözlüğü: lib/skills/*.json. Her terim: görünen ad, TR/EN eşanlamlı ve kısaltmalar, sektör anahtarı.
// Yeni meslek eklemek: yeni bir <sektör>.json dosyası yazıp aşağıdaki SECTOR_FILES'a eklemek yeter.
import engineering from "./engineering.json";
import it from "./it.json";
import { sameWord, tokenize } from "../tokens";

/** nameIsAlias=false: ad tek başına belirsiz ("Go", "C", "R"); yalnızca aliases eşleşir. */
export type SkillTerm = { name: string; aliases: string[]; sector: string; nameIsAlias?: boolean };
const SECTOR_FILES: SkillTerm[][] = [it, engineering];

/** Terimi bulduran yazımlar (ad dahil, nameIsAlias=false hariç). */
export const phrasesOf = (t: SkillTerm): string[] => [...new Set([...(t.nameIsAlias === false ? [] : [t.name]), ...t.aliases])];

export const SKILLS: readonly SkillTerm[] = SECTOR_FILES.flat();

type Phrase = { tokens: string[]; id: number };
const byFirst = new Map<string, Phrase[]>();
for (const [id, t] of SKILLS.entries()) {
  for (const a of phrasesOf(t)) {
    const tokens = tokenize(a);
    if (!tokens.length) continue;
    const list = byFirst.get(tokens[0]) ?? [];
    list.push({ tokens, id });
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

/** Metindeki beceri kimlikleri (SKILLS dizin numarası), ilk görülme sırasıyla, tekil. En uzun eşleşme kazanır ("node js" -> Node.js, "js" -> JavaScript sayılmaz). */
export function findSkills(text: string): number[] {
  const toks = tokenize(text);
  const out = new Set<number>();
  for (let i = 0; i < toks.length; ) {
    const cs = candidates(toks[i]);
    const m = cs?.find((p) => p.tokens.every((w, k) => i + k < toks.length && (k === 0 || sameWord(toks[i + k], w))));
    if (m) {
      out.add(m.id);
      i += m.tokens.length;
    } else i++;
  }
  return [...out];
}

export const skillName = (id: number): string => SKILLS[id].name;
