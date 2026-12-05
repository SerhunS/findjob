// İlana özel CV: yalnızca kullanıcının gerçeklerinden yapılandırılmış belge. PDF/Word çıktıları lib/cv-render.ts'te.
import { ALL_ENGINEERING, FIELDS } from "./taxonomy";

export type Lang = "tr" | "en";

const TR_HINT = /[çğıİöşü]|\b(ve|ile|için|bir|deneyim|aranıyor|başvuru|pozisyon|yazılım|geliştirici|mühendis)\b/giu;
const EN_HINT = /\b(the|and|with|for|you|our|we|experience|team|will|are|requirements|responsibilities)\b/giu;

/** İlan dili: Türkçe işaretleri ile İngilizce sözcükleri sayar; eşitlikte Türkçe. */
export function detectLang(text: string): Lang {
  const tr = text.match(TR_HINT)?.length ?? 0;
  const en = text.match(EN_HINT)?.length ?? 0;
  return en > tr ? "en" : "tr";
}

/** Profil alanlarından ilana en uygun CV rolü. all_engineering -> genel CV. */
export function chooseCvField(profileFields: string[], jobFields: string[]): string {
  if (profileFields.includes(ALL_ENGINEERING) || profileFields.length === 0) return ALL_ENGINEERING;
  return profileFields.find((f) => jobFields.includes(f)) ?? profileFields[0];
}

export type FactRow = { kind: string; data: unknown };
export type CvItem = { head?: string; sub?: string; text?: string; bullets?: string[] };
export type CvSection = { title: string; items: CvItem[] };
export type CvDoc = { lang: Lang; name: string; headline: string; links: string[]; sections: CvSection[] };

const TITLES: Record<Lang, Record<string, string>> = {
  tr: { summary: "Özet", experience: "Deneyim", education: "Eğitim", project: "Projeler", skill: "Beceriler", certificate: "Sertifikalar", language: "Diller" },
  en: { summary: "Summary", experience: "Experience", education: "Education", project: "Projects", skill: "Skills", certificate: "Certificates", language: "Languages" },
};
const ORDER = ["summary", "experience", "education", "project", "skill", "certificate", "language"];

const s = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const a = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x.trim()) : []);
const rec = (d: unknown) => (d && typeof d === "object" ? (d as Record<string, unknown>) : {});
const month = (m: string) => (/^\d{4}-\d{2}$/.test(m) ? `${m.slice(5)}/${m.slice(0, 4)}` : m);
const range = (d: Record<string, unknown>, lang: Lang) => {
  const start = s(d.start);
  if (!start) return s(d.end) ? month(s(d.end)) : "";
  return `${month(start)} – ${s(d.end) ? month(s(d.end)) : lang === "tr" ? "Devam" : "Present"}`;
};
const pipe = (...x: string[]) => x.filter(Boolean).join(" | ");

export function fieldHeadline(field: string): string {
  return field === ALL_ENGINEERING ? "" : (FIELDS.find((f) => f.id === field)?.label ?? "");
}

export function buildCvDoc(o: { name: string; facts: FactRow[]; field: string; lang: Lang }): CvDoc {
  const { lang } = o;
  const by = (k: string) => o.facts.filter((f) => f.kind === k).map((f) => rec(f.data));
  const items: Record<string, CvItem[]> = {
    summary: by("summary").map((d) => ({ text: s(d.text) })),
    experience: by("experience").map((d) => ({ head: pipe(s(d.title), s(d.company)), sub: range(d, lang), bullets: a(d.bullets) })),
    education: by("education").map((d) => ({ head: pipe(s(d.degree), s(d.school)), sub: range(d, lang), text: s(d.note) })),
    project: by("project").map((d) => ({ head: s(d.name), sub: s(d.url), text: s(d.description) })),
    skill: by("skill").map((d) => ({ text: [s(d.category), a(d.items).join(", ")].filter(Boolean).join(": ") })),
    certificate: by("certificate").map((d) => ({ head: s(d.name), sub: [s(d.issuer), month(s(d.date))].filter(Boolean).join(" · ") })),
    language: [{ text: by("language").map((d) => (s(d.level) ? `${s(d.name)} (${s(d.level)})` : s(d.name))).join(", ") }],
  };
  const sections = ORDER.map((k) => ({ title: TITLES[lang][k], items: items[k].filter((i) => i.head || i.text) })).filter((x) => x.items.length);
  // shortcut: gerçekler sırayla yazılır; ilana göre öne çıkarma/sıralama yok. Gerekirse puanla (apply-mail.rankFacts).
  const links = by("link").filter((d) => s(d.url)).map((d) => `${s(d.label) || "Link"}: ${s(d.url)}`);
  return { lang, name: o.name, headline: fieldHeadline(o.field), links, sections };
}
