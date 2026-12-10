// cv-tailor: kişinin gerçekleri + ilan analizi -> ilana uyarlanmış madde metni/sırası, teknoloji ve beceri sırası, özet, başlık satırı. Ayrıntı: README.md, docs/AI-SKILLS.md.
// Model çıktısı güvenilmez: her madde kendi kaynak kaydına dayanmalı (beceri, sayı, özel ad, ≥%70 sözcük); geçmeyen madde tek tek özgün metnine döner.
import { BULLET_MAX, byRelevance, knownText, sourceBullets, textRelevance, validateBullet, validateHeadline, validateSummary, type FactEdit, type IdFact, type JobSkills, type TailorOutput } from "../../../cv-tailor";
import { findSkills } from "../../../skills";
import { runSkill, type RunOpts, type Skill } from "../../skill";
import { SYSTEM } from "./prompt";

export const VERSION = 1;
const MAX_EDITS = 100;
const WANTS_MAX = 20;
const rec = (d: unknown) => (d && typeof d === "object" ? (d as Record<string, unknown>) : {});
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export type TailorInput = {
  jobTitle: string;
  /** İlanın istediği (gerekli/tercih) beceri kimlikleri; sıralama ve yedek bunlara bakar. */
  required: number[];
  preferred: number[];
  /** İlan analizinden: şart etiketleri ve sorumluluklar (yalnız istem içindir). */
  wants: string[];
  responsibilities: string[];
  /** İlanın istediği ve kişide gerçekten olan becerilerin adları. */
  keywords: string[];
  headline: string;
  summary: string;
  /** Kişinin gerçekleri (iletişim ve bağlantılar hariç), kimlikleriyle. Onaylı ("Var") beceriler ilgili kaydın teknolojisine zaten eklenmiş gelir. */
  facts: IdFact[];
};

const TAILORABLE = new Set(["experience", "project", "skill"]);
const js = (i: TailorInput): JobSkills => ({ required: i.required, preferred: i.preferred });

/** Ham model çıktısı -> gevşek şema (zarf); içerik doğrulaması validate'te. */
function parse(raw: unknown): TailorOutput | null {
  const o = rec(raw);
  if (!Array.isArray(o.facts) && typeof o.summary !== "string" && typeof o.headline !== "string") return null;
  const facts = (Array.isArray(o.facts) ? o.facts : []).slice(0, MAX_EDITS).flatMap((x): FactEdit[] => {
    const e = rec(x);
    if (typeof e.id !== "string") return [];
    const bullets = Array.isArray(e.bullets)
      ? e.bullets.flatMap((b) => {
          const r = rec(b);
          return typeof r.text === "string" && typeof r.from === "number" && Number.isInteger(r.from) ? [{ from: r.from, text: r.text }] : [];
        })
      : undefined;
    return [{ id: e.id, bullets, tech: Array.isArray(e.tech) ? strs(e.tech) : undefined, items: Array.isArray(e.items) ? strs(e.items) : undefined }];
  });
  return { facts, summary: typeof o.summary === "string" ? o.summary : undefined, headline: typeof o.headline === "string" ? o.headline : undefined };
}

/** `got`, `orig` öğelerinin yeniden sıralanmışı mı: büyük/küçük harfsiz eşleşir, bilinmeyen öğe atılır, eksikler özgün sırayla sona eklenir (hiçbir öğe düşmez, eklenmez). Sıra değişmediyse undefined. */
function permutation(orig: string[], got: string[] | undefined): string[] | undefined {
  if (!got) return undefined;
  const key = (s: string) => s.trim().toLowerCase();
  const out: string[] = [];
  for (const g of got) {
    const hit = orig.find((o) => key(o) === key(g));
    if (hit && !out.includes(hit)) out.push(hit);
  }
  for (const o of orig) if (!out.includes(o)) out.push(o);
  return out.some((x, i) => x !== orig[i]) ? out : undefined;
}

/** Madde/teknoloji/beceri sıralaması kurala göre (metin değişmez): her kayıtta ilanla ilgili olan önce. Değişmeyen kayıt çıktıda yer almaz. */
function fallbackEdits(input: TailorInput): FactEdit[] {
  const j = js(input);
  const edits: FactEdit[] = [];
  for (const f of input.facts) {
    if (!TAILORABLE.has(f.kind)) continue;
    const d = rec(f.data);
    const e: FactEdit = { id: f.id };
    if (f.kind !== "skill") {
      const src = sourceBullets(f);
      const order = byRelevance(src.map((_, i) => i), (i) => textRelevance(src[i], j));
      if (order.some((x, i) => x !== i)) e.bullets = order.map((from) => ({ from, text: src[from] }));
      e.tech = permutation(strs(d.tech), byRelevance(strs(d.tech), (t) => textRelevance(t, j, true)));
    } else e.items = permutation(strs(d.items), byRelevance(strs(d.items), (t) => textRelevance(t, j, true)));
    if (e.bullets || e.tech || e.items) edits.push(e);
  }
  return edits;
}

const fallback = (input: TailorInput): TailorOutput => ({ facts: fallbackEdits(input) });

/** Doğrulanmış çıktı: bölümleri tamamlanır (modelin atladığı kayıtlar kural sıralamasını alır). Hiç değişiklik kalmadıysa null. */
export function validateTailor(out: TailorOutput, input: TailorInput): TailorOutput | null {
  const by = new Map(input.facts.map((f) => [f.id, f]));
  const fb = new Map(fallbackEdits(input).map((e) => [e.id, e]));
  const seen = new Set<string>();
  const facts: FactEdit[] = [];
  for (const e of out.facts.slice(0, MAX_EDITS)) {
    const f = by.get(e.id);
    if (!f || !TAILORABLE.has(f.kind) || seen.has(e.id)) continue;
    seen.add(e.id);
    const d = rec(f.data);
    const ok: FactEdit = { id: e.id };
    const dflt = fb.get(e.id);
    if (f.kind !== "skill") {
      const src = sourceBullets(f);
      if (e.bullets && src.length) {
        const source = knownText(f.data);
        const used = new Set<number>();
        const list: { from: number; text: string }[] = [];
        for (const b of e.bullets) {
          if (b.from < 0 || b.from >= src.length || used.has(b.from)) continue;
          used.add(b.from);
          list.push({ from: b.from, text: validateBullet(b.text, { orig: src[b.from], source }) ?? src[b.from] });
        }
        src.forEach((text, from) => !used.has(from) && list.push({ from, text })); // modelin atladığı madde düşmez
        if (list.some((b, i) => b.from !== i || b.text !== src[b.from])) ok.bullets = list;
      } else ok.bullets = dflt?.bullets;
      ok.tech = e.tech ? permutation(strs(d.tech), e.tech) : dflt?.tech;
    } else ok.items = e.items ? permutation(strs(d.items), e.items) : dflt?.items;
    if (ok.bullets || ok.tech || ok.items) facts.push(ok);
  }
  for (const e of fb.values()) if (!seen.has(e.id)) facts.push(e);
  const known = { facts: input.facts, original: input.summary };
  const summary = out.summary ? (validateSummary(out.summary, known) ?? undefined) : undefined;
  const headline = out.headline ? (validateHeadline(out.headline, { facts: input.facts, original: input.headline }) ?? undefined) : undefined;
  const res: TailorOutput = { facts, ...(summary && summary !== input.summary ? { summary } : {}), ...(headline && headline !== input.headline ? { headline } : {}) };
  return res.facts.length || res.summary || res.headline ? res : null;
}

/** AI_FIXTURES=1 (yalnız testte): her deneyim/projede ilanla ilgili, kayıtta zaten listelenmiş bir teknolojiyi madde sonuna ekler ve o maddeyi öne alır; özet sonuna anahtar kelimeleri ekler. Hepsi doğrulamadan geçer. */
function fixture(input: TailorInput): TailorOutput | null {
  const j = js(input);
  const facts: FactEdit[] = fallbackEdits(input).filter((e) => e.items);
  for (const f of input.facts) {
    if (f.kind !== "experience" && f.kind !== "project") continue;
    const src = sourceBullets(f);
    const tech = strs(rec(f.data).tech);
    if (!src.length || !tech.length) continue;
    const pick = byRelevance(src.map((_, i) => i), (i) => textRelevance(src[i], j))[0];
    const have = new Set(findSkills(src[pick]));
    const add = tech.find((t) => textRelevance(t, j, true) > 0 && !findSkills(t, { loose: true }).every((i) => have.has(i)));
    if (!add) continue;
    const text = `${src[pick].replace(/[.;,\s]+$/, "")}, using ${add}`;
    if (text.length > BULLET_MAX) continue;
    const order = [pick, ...src.map((_, i) => i).filter((i) => i !== pick)];
    facts.push({ id: f.id, bullets: order.map((from) => ({ from, text: from === pick ? text : src[from] })), tech: permutation(tech, byRelevance(tech, (t) => textRelevance(t, j, true))) });
  }
  const orig = input.summary;
  const summary = orig && input.keywords.length ? `${/[.!?]$/.test(orig) ? orig : `${orig}.`} Hands-on experience with ${input.keywords.slice(0, 3).join(", ")}.` : undefined;
  const out: TailorOutput = { facts, ...(summary ? { summary } : {}) };
  return validateTailor(out, input) ?? out; // runSkill fixture'ı doğrulamadan geçirmez: burada geçirip kural sıralamasıyla tamamla
}

export const cvTailor: Skill<TailorInput, TailorOutput> = {
  name: "cv-tailor",
  maskPii: true,
  version: VERSION,
  purpose: "Kişinin gerçeklerinden ilana uyarlanmış CV metni ve sırası üretir; kaynakta olmayanı atar.",
  settings: { temperature: 0.2, json: true, timeoutMs: 40_000, maxInputChars: 24_000 },
  buildPrompt: (i) => ({
    system: SYSTEM,
    user: JSON.stringify({
      job: { title: i.jobTitle, keywords: i.keywords, requirements: i.wants.slice(0, WANTS_MAX), responsibilities: i.responsibilities.slice(0, 8) },
      headline: i.headline,
      summary: i.summary,
      facts: i.facts.filter((f) => TAILORABLE.has(f.kind)).map((f) => {
        const d = rec(f.data);
        return f.kind === "skill"
          ? { id: f.id, kind: f.kind, category: str(d.category), items: strs(d.items) }
          : { id: f.id, kind: f.kind, company: str(d.company) || str(d.name), title: str(d.title), bullets: sourceBullets(f), tech: strs(d.tech) };
      }),
    }),
  }),
  parse,
  validate: validateTailor,
  fallback,
  fixture,
};

/** Tek uyarlama: AI (ya da fixture/yedek). Kota çağıranın işidir (1 kullanıcı eylemi = 1 AI işlemi). */
export const tailorCv = (input: TailorInput, opts: RunOpts = {}) => runSkill(cvTailor, input, opts);
