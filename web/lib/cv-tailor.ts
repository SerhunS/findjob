// İlana özel CV (G3): saf kısım. Seçim = bölüm içi kayıt sırası (en ilgili önce), özet yeniden yazımı ve doğrulaması, puan farkı dökümü.
// Hiçbir şey uydurulmaz: yeni beceri yalnız kullanıcının "Var" dediğinden gelir; özet yalnız gerçeklerdeki bilgiyle yazılabilir.
import type { CvDoc } from "./cv-doc";
import { findSkills } from "./skills";

export type IdFact = { id: string; kind: string; data: unknown };
export type JobSkills = { required: number[]; preferred: number[] };
/** Önizleme vurguları: add = eklenen beceri adları (yeşil vurgu), up = öne alınan kayıt adları (↑), summary = yeniden yazılmış özet, text = yeniden yazılan diğer metinler (madde, başlık satırı; hepsi yeşil vurgu). */
export type CvMarks = { add: string[]; up: string[]; summary?: string; text?: string[] };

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
/** Aşama aşama (yuvarlanmış 0–100) puanlar: genel CV, + onaylı beceriler, + sıralama, + özet, + yeniden yazılan maddeler/başlık. */
export type Stages = { before: number; skills: number; order: number; summary: number; bullets: number };
export type Line = { points: number; text: string };

export const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);

/** Puanın nereden geldiği. Her satırın puanı iki aşama farkıdır; uygulanmayan aşama 0 fark verir ve satırı olmaz, toplam = son − ilk. */
export function breakdown(st: Stages, n: { skills: number; moved: string; summary: boolean; bullets: boolean }): Line[] {
  return [
    n.skills ? { points: st.skills - st.before, text: `'Bende var' dediğin ${n.skills} beceri eklendi` } : null,
    n.moved ? { points: st.order - st.skills, text: `ilgili ${n.moved} öne alındı` } : null,
    n.summary ? { points: st.summary - st.order, text: "özet ilandaki anahtar kelimeleri içeriyor" } : null,
    n.bullets ? { points: st.bullets - st.summary, text: "maddeler ilana göre uyarlandı" } : null,
  ].filter((x): x is Line => !!x);
}

// ---- Metin dayalılığı (özet, başlık satırı, maddeler) ----
const allStrings = (v: unknown): string[] => (typeof v === "string" ? [v] : Array.isArray(v) ? v.flatMap(allStrings) : v && typeof v === "object" ? Object.values(v).flatMap(allStrings) : []);
export const SUMMARY_MAX = 600;
export const BULLET_MAX = 300;
export const HEADLINE_MAX = 90;
const tokens = (s: string) => s.match(/[\p{L}\p{N}+#.]+/gu) ?? [];
const trimDots = (w: string) => w.toLowerCase().replace(/\.+$/, "");

/** Bir kaydın (ya da tüm gerçeklerin) bütün metinleri: yeniden yazılan metnin dayanabileceği tek kaynak. */
export const knownText = (...parts: unknown[]): string => parts.flatMap(allStrings).join("\n");

/** Kesin kurallar: metindeki her sayı, beceri (lib/skills) ve cümle ortasındaki büyük harfli özel ad `known` metninde de geçmeli. */
// Rol şişirme: kaynakta liderlik/yönetim ifadesi yokken yeniden yazımın eklediği "led/managed/liderlik" vb. (araştırma: Takano 2026).
const ROLE = /\b(?:led|lead(?:s|ing|er|ers|ership)?|manag(?:e|ed|es|ing|er|ers|ement)|head(?:ed|ing)?|supervis\w*|spearhead\w*|overs(?:aw|ee|ees|eeing)|direct(?:ed|ing)|mentor\w*|lider\w*|y[öo]net(?:tim|ti|ir|en|ici|icisi)\w*)\b/giu;
const roleWords = (s: string) => new Set([...s.toLowerCase().matchAll(ROLE)].map((m) => m[0].slice(0, 4)));
/** Metin kaynakta olmayan bir liderlik/yönetim rolü iddia ediyor mu? ("led" ile "lead" aynı kök sayılır.) */
export function roleInflated(text: string, known: string): boolean {
  const have = roleWords(known);
  const norm = (w: string) => (w === "led" ? "lead" : w);
  const haveN = new Set([...have].map(norm));
  return [...roleWords(text)].some((w) => !haveN.has(norm(w)));
}

export function checkGrounded(text: string, known: string): boolean {
  const words = new Set(tokens(known).map(trimDots));
  const has = (w: string) => words.has(trimDots(w));
  if ((text.match(/\d+(?:[.,]\d+)?/g) ?? []).some((n) => !has(n))) return false;
  if (roleInflated(text, known)) return false;
  const knownSkills = new Set([...findSkills(known), ...findSkills(known, { loose: true })]);
  if (findSkills(text).some((i) => !knownSkills.has(i))) return false;
  for (const m of text.matchAll(/(?<![\p{L}\p{N}])\p{Lu}[\p{L}\p{N}+#.-]+/gu)) {
    const start = m.index === 0 || /[.!?]\s+$/.test(text.slice(0, m.index));
    if (!start && !has(m[0])) return false;
  }
  return true;
}

// Bağlaç/edat gibi içerik taşımayan sözcükler: "using", "with"... yeniden yazımda serbest.
const GLUE = new Set("with using that this from into across over under while also their they them which where when what then than through within about after before each both such more most only used uses based have been being were your ours".split(" "));
const stem = (w: string) => (w.length >= 6 ? w.slice(0, 5) : w);
const contentWords = (s: string) => (s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length >= 4 && !GLUE.has(w));

/** İçerik sözcüklerinin en az %70'i kaynakta olmalı (kök karşılaştırması: "optimized"/"optimizing"). Hiç içerik sözcüğü yoksa geçer. */
// shortcut: kök = ilk 5 harf (≥6 harfli sözcükte); gerçek bir kök çıkarıcı yok. Sayı/beceri/özel ad denetimi (checkGrounded) zaten kesin.
export function ratioOk(text: string, known: string, min = 0.7): boolean {
  const have = new Set(contentWords(known).map(stem));
  const w = contentWords(text);
  return !w.length || w.filter((x) => have.has(stem(x))).length / w.length >= min;
}

/**
 * Yeniden yazılmış özeti doğrular; geçerse temizlenmiş metin, yoksa null (çağıran eski özeti korur).
 * Reddedilir: gerçeklerde ve eski özette olmayan beceri, sayı ya da özel ad (cümle ortasında büyük harfle başlayan sözcük: şirket, ürün, okul).
 */
export function validateSummary(text: string, o: { facts: { data: unknown }[]; original: string }): string | null {
  const t = text.replace(/\s+/g, " ").trim();
  if (!t || t.length > SUMMARY_MAX) return null;
  return checkGrounded(t, knownText(o.original, o.facts.map((f) => f.data))) ? t : null;
}

/** Üst çubuktaki başlık satırı: tek satır, kısa, gerçeklerdeki bilgiyle sınırlı; sözcüklerin çoğu kaynakta geçmeli. */
export function validateHeadline(text: string, o: { facts: { data: unknown }[]; original: string }): string | null {
  const t = text.replace(/\s+/g, " ").trim();
  if (!t || t.length > HEADLINE_MAX) return null;
  const known = knownText(o.original, o.facts.map((f) => f.data));
  return checkGrounded(t, known) && ratioOk(t, known) ? t : null;
}

/**
 * Yeniden yazılmış tek madde: kendi kaynak kaydının metinlerine dayanmalı (başka kayıttaki beceri/sayı/ad geçmez),
 * ≥%70 içerik sözcüğü kaynakta, uzunluk sınırlı. `orig`le aynıysa geçer.
 */
export function validateBullet(text: string, o: { orig: string; source: string }): string | null {
  const t = text.replace(/\s+/g, " ").trim();
  if (t === o.orig) return t;
  if (!t || t.length > Math.min(BULLET_MAX, Math.max(o.orig.length * 2, o.orig.length + 80))) return null;
  return checkGrounded(t, o.source) && ratioOk(t, o.source) ? t : null;
}

// ---- Madde/teknoloji/beceri sıralaması ve uygulama ----
/** Bir deneyim/projenin CV'de görünen maddeleri (projede açıklama ilk madde; cv-doc buildCvDoc ile aynı). */
export function sourceBullets(f: IdFact): string[] {
  const d = rec(f.data);
  const b = strs(d.bullets).map((x) => x.trim()).filter(Boolean);
  return f.kind === "project" ? [...strs(d.description).map((x) => x.trim()).filter(Boolean), ...b] : b;
}

/** Kısa bir metnin (madde, teknoloji adı, beceri) ilana ilgisi; `loose` = tek başına terim listesi. */
export function textRelevance(text: string, js: JobSkills, loose = false): number {
  const have = new Set(findSkills(text, loose ? { loose: true } : undefined));
  return js.required.filter((i) => have.has(i)).length * REQUIRED_WEIGHT + js.preferred.filter((i) => have.has(i)).length;
}

/** Kararlı sıralama: ilgisi yüksek öne, eşitlikte kullanıcının sırası. */
export const byRelevance = <T,>(items: T[], score: (x: T) => number): T[] => items.map((x, n) => ({ x, n, r: score(x) })).sort((a, b) => b.r - a.r || a.n - b.n).map((e) => e.x);

/** Beceri tarafı çıktısı: kayıt başına yeni madde listesi (her biri özgün maddenin `from` dizinine bağlı), teknoloji ve beceri öğesi sırası. */
export type FactEdit = { id: string; bullets?: { from: number; text: string }[]; tech?: string[]; items?: string[] };
export type TailorOutput = { facts: FactEdit[]; summary?: string; headline?: string };

/**
 * Çıktıyı gerçeklerin kopyasına uygular (veritabanındaki gerçeklere dokunulmaz). `text=false`: maddelerin yalnız sırası uygulanır, metni özgün kalır.
 * Projede açıklama maddelere katıldığı için boşaltılır (CV'de zaten ilk madde).
 */
export function applyTailor(facts: IdFact[], out: TailorOutput, text: boolean): IdFact[] {
  const by = new Map(out.facts.map((e) => [e.id, e]));
  return facts.map((f) => {
    const e = by.get(f.id);
    if (!e) return f;
    const d = { ...rec(f.data) };
    if (e.bullets) {
      const src = sourceBullets(f);
      d.bullets = e.bullets.map((b) => (text ? b.text : src[b.from]));
      if (f.kind === "project") d.description = "";
    }
    if (e.tech) d.tech = e.tech;
    if (e.items) d.items = e.items;
    return { ...f, data: d };
  });
}

/** Yeniden yazılan (özgününden farklı) maddeler: önizlemede yeşil. */
export function rewrittenBullets(facts: IdFact[], out: TailorOutput): string[] {
  const by = new Map(facts.map((f) => [f.id, f]));
  return out.facts.flatMap((e) => {
    const f = by.get(e.id);
    const src = f ? sourceBullets(f) : [];
    return (e.bullets ?? []).filter((b) => b.text !== src[b.from]).map((b) => b.text);
  });
}
