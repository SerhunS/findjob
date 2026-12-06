// İlana özel CV (G3): saf kısım. Seçim = bölüm içi kayıt sırası (en ilgili önce), özet yeniden yazımı ve doğrulaması, puan farkı dökümü.
// Hiçbir şey uydurulmaz: yeni beceri yalnız kullanıcının "Var" dediğinden gelir; özet yalnız gerçeklerdeki bilgiyle yazılabilir.
import { aiChat } from "./ai";
import type { CvDoc } from "./cv-doc";
import { findSkills } from "./skills";

export type IdFact = { id: string; kind: string; data: unknown };
export type JobSkills = { required: number[]; preferred: number[] };
/** Önizleme vurguları: add = eklenen beceri adları (yeşil vurgu), up = öne alınan kayıt adları (↑), summary = yeniden yazılmış özet (yeşil vurgu). */
export type CvMarks = { add: string[]; up: string[]; summary?: string };

const REQUIRED_WEIGHT = 2; // puanlayıcıdaki requiredBoost ile aynı ruh: gerekli beceri tercih edilenin iki katı
const rec = (d: unknown) => (d && typeof d === "object" ? (d as Record<string, unknown>) : {});
const strs = (v: unknown): string[] => (typeof v === "string" ? [v] : Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

/** Kaydın ilana ilgisi: içerdiği ilan becerileri, gerekli ×2 + tercih ×1. Beceri listeleri gevşek, serbest metin sıkı okunur (puanlayıcıyla aynı kural). */
export function relevance(kind: string, data: unknown, js: JobSkills): number {
  const d = rec(data);
  const said: string[] = [];
  const listed: string[] = [];
  if (kind === "experience") {
    said.push(...strs(d.title), ...strs(d.bullets));
    listed.push(...strs(d.tech));
  } else if (kind === "project") {
    said.push(...strs(d.name), ...strs(d.description), ...strs(d.bullets));
    listed.push(...strs(d.tech));
  } else if (kind === "skill") listed.push(...strs(d.items));
  else if (kind === "certificate") said.push(...strs(d.name));
  const have = new Set([...findSkills(said.join("\n")), ...findSkills(listed.join(", "), { loose: true })]);
  return js.required.filter((i) => have.has(i)).length * REQUIRED_WEIGHT + js.preferred.filter((i) => have.has(i)).length;
}

// shortcut: yalnız bu dört bölümün kayıtları yeniden sıralanır; eğitim ve diller kullanıcının sırasında kalır, hiçbir kayıt atılmaz.
const TAILORED = ["experience", "project", "skill", "certificate"];

/** Tüm kayıtların yeni sırası (kimlikler). Her bölümde kararlı sıralama: ilgisi yüksek öne, eşitlikte kullanıcının sırası. */
export function tailorOrder(facts: IdFact[], js: JobSkills): string[] {
  const out = [...facts];
  for (const kind of TAILORED) {
    const at = facts.flatMap((f, i) => (f.kind === kind ? [i] : []));
    const sorted = at.map((i, n) => ({ f: facts[i], n, r: relevance(kind, facts[i].data, js) })).sort((a, b) => b.r - a.r || a.n - b.n);
    at.forEach((i, k) => (out[i] = sorted[k].f));
  }
  return out.map((f) => f.id);
}

const KEYS: Record<string, { label: string; keys: (cv: CvDoc) => string[] }> = {
  experience: { label: "deneyim", keys: (cv) => cv.experience.map((e) => e.company) },
  project: { label: "proje", keys: (cv) => cv.projects.map((p) => p.name) },
  skill: { label: "beceri grubu", keys: (cv) => cv.skills.map((k) => k.category) },
  certificate: { label: "sertifika", keys: (cv) => cv.certifications },
};

/** `after`da `before`a göre yukarı çıkan kayıtlar (bölüm içinde daha öne gelenler). */
export function movedUp(before: CvDoc, after: CvDoc): { label: string; key: string }[] {
  return Object.values(KEYS).flatMap(({ label, keys }) => {
    const b = keys(before);
    return keys(after).flatMap((key, i) => (key && b.indexOf(key) > i ? [{ label, key }] : []));
  });
}

/** "2 proje, 1 deneyim". */
export function movedText(m: { label: string }[]): string {
  const n = new Map<string, number>();
  for (const x of m) n.set(x.label, (n.get(x.label) ?? 0) + 1);
  return [...n].map(([l, c]) => `${c} ${l}`).join(", ");
}

// ---- Puan farkı ----
/** Aşama aşama (yuvarlanmış 0–100) puanlar: genel CV, + onaylı beceriler, + sıralama, + özet. */
export type Stages = { before: number; skills: number; order: number; summary: number };
export type Line = { points: number; text: string };

export const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);

/** Puanın nereden geldiği. Her satırın puanı iki aşama farkıdır; uygulanmayan aşama 0 fark verir ve satırı olmaz, toplam = son − ilk. */
export function breakdown(st: Stages, n: { skills: number; moved: string; summary: boolean }): Line[] {
  return [
    n.skills ? { points: st.skills - st.before, text: `'Bende var' dediğin ${n.skills} beceri eklendi` } : null,
    n.moved ? { points: st.order - st.skills, text: `ilgili ${n.moved} öne alındı` } : null,
    n.summary ? { points: st.summary - st.order, text: "özet ilandaki anahtar kelimeleri içeriyor" } : null,
  ].filter((x): x is Line => !!x);
}

// ---- Özet ----
const allStrings = (v: unknown): string[] => (typeof v === "string" ? [v] : Array.isArray(v) ? v.flatMap(allStrings) : v && typeof v === "object" ? Object.values(v).flatMap(allStrings) : []);
export const SUMMARY_MAX = 600;

/**
 * Yeniden yazılmış özeti doğrular; geçerse temizlenmiş metin, yoksa null (çağıran eski özeti korur).
 * Reddedilir: gerçeklerde ve eski özette olmayan beceri, sayı ya da özel ad (cümle ortasında büyük harfle başlayan sözcük: şirket, ürün, okul).
 */
export function validateSummary(text: string, o: { facts: { data: unknown }[]; original: string }): string | null {
  const t = text.replace(/\s+/g, " ").trim();
  if (!t || t.length > SUMMARY_MAX) return null;
  const known = [o.original, ...o.facts.flatMap((f) => allStrings(f.data))].join("\n");
  const words = new Set((known.match(/[\p{L}\p{N}+#.]+/gu) ?? []).map((w) => w.toLowerCase().replace(/\.+$/, "")));
  const has = (w: string) => words.has(w.toLowerCase().replace(/\.+$/, ""));
  if ((t.match(/\d+(?:[.,]\d+)?/g) ?? []).some((n) => !has(n))) return null;
  const knownSkills = new Set([...findSkills(known), ...findSkills(known, { loose: true })]);
  if (findSkills(t).some((i) => !knownSkills.has(i))) return null;
  for (const m of t.matchAll(/(?<![\p{L}\p{N}])\p{Lu}[\p{L}\p{N}+#.-]+/gu)) {
    const start = m.index === 0 || /[.!?]\s+$/.test(t.slice(0, m.index));
    if (!start && !has(m[0])) return null;
  }
  return t;
}

const PROMPT = `You rewrite a candidate's professional summary for one job. Use ONLY the facts provided. Never add skills, tools, companies, schools, numbers, years or achievements that are not in the facts or the original summary. You may reorder, shorten and emphasise the given KEYWORDS the candidate really has. Keep the language of the original summary, at most 3 sentences and 500 characters. Reply as JSON: {"summary":"..."}`;

/** Yapay zekâ (OpenAI uyumlu) ile özeti yeniden yazar; hata/boş yanıtta null. AI_FIXTURES=1 (yalnız testte): ağ yerine sabit, doğrulamadan geçen bir yazım. */
export async function rewriteSummary(o: { original: string; jobTitle: string; keywords: string[]; facts: string }, fetchImpl?: typeof fetch): Promise<string | null> {
  if (process.env.AI_FIXTURES === "1") return o.keywords.length ? `${/[.!?]$/.test(o.original) ? o.original : `${o.original}.`} Hands-on experience with ${o.keywords.slice(0, 3).join(", ")}.` : null;
  const r = await aiChat({ system: PROMPT, user: JSON.stringify({ original: o.original, job: o.jobTitle, KEYWORDS: o.keywords, facts: o.facts.slice(0, 6000) }), json: true, temperature: 0.2, fetchImpl });
  const s = r && typeof r === "object" ? (r as { summary?: unknown }).summary : null;
  return typeof s === "string" ? s : null;
}
