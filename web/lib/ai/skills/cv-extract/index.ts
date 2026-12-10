// cv-extract: yapılandırılmamış özgeçmiş metni → gerçekler (Draft[]). Ayrıntı: README.md, docs/AI-SKILLS.md.
// Çıktı güvenilmez sayılır: şemaya göre doğrulanır, kaynak metinde geçmeyen öğeler atılır. Fallback yok (null): çağıran kural tabanlı lib/cv-extract.ts'e düşer.
import { factToForm, isFactKind, parseFact, FACT_SPECS, type FactData } from "../../../facts";
import { fold, mk, type Draft } from "../../../cv-extract";
import { runSkill, type RunOpts, type Skill } from "../../skill";
import { PROMPT } from "./prompt";

export const VERSION = 1;
const AI_INPUT_MAX = 12_000;
const MAX_ITEMS = 60;

const norm = (s: string) => fold(s).replace(/\s+/g, " ").trim();
const wordsOf = (s: string) => norm(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 3);

/** Model çıktısını (ham JSON) doğrular; kaynak metinde geçmeyen her şeyi eler. */
export function validateAiOutput(raw: unknown, source: string): Draft[] {
  const src = norm(source);
  const srcWords = new Set(wordsOf(source));
  const items = raw && typeof raw === "object" ? (raw as { items?: unknown }).items : null;
  if (!Array.isArray(items)) return [];
  const out: Draft[] = [];
  for (const it of items.slice(0, MAX_ITEMS)) {
    const kind = (it as { kind?: unknown })?.kind;
    const d = (it as { data?: unknown })?.data;
    if (!isFactKind(kind) || !d || typeof d !== "object") continue;
    const part: Record<string, string | string[]> = {};
    let ok = true;
    for (const s of FACT_SPECS[kind]) {
      const v = (d as Record<string, unknown>)[s.key];
      const strs = Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : typeof v === "string" ? [v] : [];
      const vals = strs.map((x) => x.trim()).filter(Boolean);
      if (s.type === "month" || s.type === "url") {
        // Ay serbest (metinde "Haz 2024" geçer, ISO geçmez); URL kaynakta geçmeli.
        const x = vals[0] ?? "";
        part[s.key] = s.type === "url" && x && !src.includes(norm(x).replace(/^https?:\/\//, "").replace(/\/$/, "")) ? "" : x;
      } else if (s.type === "text") {
        const x = vals[0] ?? "";
        if (x && !src.includes(norm(x))) ok = false; // anahtar metin kaynakta yok: uydurma
        part[s.key] = x;
      } else if (s.type === "list") {
        part[s.key] = vals.filter((x) => src.includes(norm(x))); // kaynakta olmayan beceriyi at
      } else {
        // textarea / lines: yeniden yazılmış olabilir; sözcüklerin çoğu kaynakta geçmeli.
        const joined = vals.join(" ");
        const w = wordsOf(joined);
        if (w.length && w.filter((x) => srcWords.has(x)).length / w.length < 0.7) ok = false;
        part[s.key] = s.type === "lines" ? vals : joined;
      }
    }
    if (!ok) continue;
    const draft = mk(kind, part);
    // Biçim doğrulaması: geçersiz ay yazımlarını boşalt, sonra şemadan geçir.
    const form = factToForm(kind, draft.data);
    for (const s of FACT_SPECS[kind]) if (s.type === "month" && !/^\d{4}-(0[1-9]|1[0-2])$/.test(form[s.key])) form[s.key] = "";
    const p = parseFact(kind, form);
    if ("error" in p) {
      // Zorunlu alan eksikse öğe atılır; isteğe bağlı hata (uzunluk vb.) için de atılır.
      continue;
    }
    out.push({ kind, data: p.data as FactData });
  }
  return out;
}

export const cvExtractSkill: Skill<string, Draft[]> = {
  name: "cv-extract",
  maskPii: true,
  version: VERSION,
  purpose: "Özgeçmiş metnini yapılandırılmış gerçeklere çevirir; kaynakta olmayanı atar.",
  settings: { temperature: 0, json: true, timeoutMs: 15_000, maxInputChars: AI_INPUT_MAX },
  buildPrompt: (text, s) => ({ system: PROMPT, user: text.slice(0, s.maxInputChars) }),
  // parse yalnız zarfı denetler (items dizisi); öğeler henüz güvenilmez, validate hepsini yeniden kurar.
  parse: (raw) => {
    const items = raw && typeof raw === "object" ? (raw as { items?: unknown }).items : null;
    return Array.isArray(items) ? (items as Draft[]) : null;
  },
  validate: (items, text) => {
    const d = validateAiOutput({ items }, text);
    return d.length ? d : null;
  },
  fallback: () => null,
};

/** Başarısız olursa (ağ, HTTP, JSON, zaman aşımı, boş sonuç) null: çağıran kurallara düşer. */
export async function extractWithAi(text: string, fetchImpl?: typeof fetch, opts: RunOpts = {}): Promise<Draft[] | null> {
  return (await runSkill(cvExtractSkill, text, { fetchImpl, ...opts })).output;
}
