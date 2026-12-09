// İlana özel CV: yalnızca kullanıcının gerçeklerinden yapılandırılmış belge. PDF/Word çıktıları lib/cv-render.ts'te.
import { normalizeSectionOrder, orderItems, type SectionKey } from "./cv-order";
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

export type FactRow = { id?: string; kind: string; data: unknown };
/** sectionOrder: bölüm anahtarları (cv-order); itemOrder: kayıt kimlikleri. İlana özel CV: genel CV'nin sectionOrder'ı kopyalanır, yalnız itemOrder değişir. */
export type CvOrder = { sectionOrder?: readonly string[] | null; itemOrder?: readonly string[] | null };
export type CvJob = { company: string; location: string; title: string; dates: string; bullets: string[]; /** Kullanılan teknolojiler (virgüllü); varsa son madde olarak "Technologies: ..." çizilir. */ tech?: string };
export type CvProject = { name: string; tech: string; bullets: string[] };
export type CvSchool = { school: string; location: string; degree: string; dates: string; bullets: string[] };
// Şablonun yapısı: sabit İngilizce başlıklar, bölüm sırası kullanıcıya ait (varsayılan şablon sırası); sütun/ikon yok.
export type CvDoc = {
  name: string;
  headline: string;
  contact: string[];
  summary: string;
  experience: CvJob[];
  skills: { category: string; items: string }[];
  certifications: string[];
  projects: CvProject[];
  education: CvSchool[];
  languages: string;
  /** Bölüm sırası (cv-order anahtarları); yoksa şablon sırası. */
  order?: SectionKey[];
  /** Kullanıcı bu ilanın CV'sinde bölümleri kendisi sıraladı (job_cv); yeniden uyarlamada sırası korunur. */
  customOrder?: boolean;
  /** Mail için: "Etiket: adres". Belgede protokolsüz adres olarak contact satırında görünür. */
  links: string[];
};

/** Şablondaki paragraf türleri; DOCX (XML örnekleri) ve PDF aynı blok listesini çizer. */
export type Block = { t: "name" | "headline" | "contact" | "heading" | "body" | "entry" | "entryTitle" | "project" | "bullet" | "skill"; a: string; b?: string; before?: number };

const s = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const a = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x.trim()) : []);
const rec = (d: unknown) => (d && typeof d === "object" ? (d as Record<string, unknown>) : {});
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const month = (m: string) => (/^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? `${MON[+m.slice(5) - 1]} ${m.slice(0, 4)}` : m);
const range = (d: Record<string, unknown>) => {
  const start = s(d.start);
  if (!start) return s(d.end) ? month(s(d.end)) : "";
  return `${month(start)} – ${s(d.end) ? month(s(d.end)) : "Present"}`;
};
const bare = (u: string) => u.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");

export function fieldHeadline(field: string): string {
  return field === ALL_ENGINEERING ? "" : (FIELDS.find((f) => f.id === field)?.label ?? "");
}

// shortcut: gerçekler kullanıcının sırasıyla yazılır; ilana göre sıralama/öne çıkarma yok (sonra yapay zekâ ile). Özet her CV'de aynı.
export function buildCvDoc(o: { name: string; facts: FactRow[]; field: string }, ord: CvOrder = {}): CvDoc {
  const facts = orderItems(o.facts, ord.itemOrder);
  const by = (k: string) => facts.filter((f) => f.kind === k).map((f) => rec(f.data));
  const contact = by("contact")[0] ?? {};
  const links = by("link").filter((d) => s(d.url));
  const certs = by("certificate").map((d) => {
    const year = s(d.date).slice(0, 4);
    return `${s(d.name)}${s(d.issuer) ? ` – ${s(d.issuer)}` : ""}${year ? `, ${year}` : ""}`;
  });
  return {
    name: o.name,
    order: normalizeSectionOrder(ord.sectionOrder),
    // Kullanıcının başlığı önce; yoksa ilanın alan etiketi.
    headline: s(contact.headline) || fieldHeadline(o.field),
    contact: [s(contact.location), s(contact.phone), s(contact.email), ...links.map((d) => bare(s(d.url)))].filter(Boolean),
    summary: by("summary").map((d) => s(d.text))[0] ?? "",
    experience: by("experience").map((d) => ({ company: s(d.company), location: s(d.location), title: s(d.title), dates: range(d), bullets: a(d.bullets), tech: a(d.tech).join(", ") })),
    skills: by("skill").map((d) => ({ category: s(d.category), items: a(d.items).join(", ") })).filter((x) => x.items),
    certifications: certs.filter((c) => s(c)),
    projects: by("project").map((d) => ({ name: s(d.name), tech: a(d.tech).join(", "), bullets: [s(d.description), ...a(d.bullets)].filter(Boolean) })),
    education: by("education").map((d) => ({
      school: s(d.school),
      location: s(d.location),
      degree: s(d.degree) + (s(d.gpa) ? `, GPA ${s(d.gpa)}` : ""),
      dates: range(d),
      bullets: s(d.note) ? [s(d.note)] : [],
    })),
    languages: by("language").map((d) => (s(d.level) ? `${s(d.name)} (${s(d.level)})` : s(d.name))).join(" | "),
    links: links.map((d) => `${s(d.label) || "Link"}: ${s(d.url)}`),
  };
}

/** cv.order sırasıyla (yoksa şablon sırası) başlık blokları ve bölümler; boş bölümler (başlığıyla) atlanır. Önizleme bölümleri seçilebilir kutular olarak çizer. */
export function cvParts(cv: CvDoc): { head: Block[]; sections: { key: SectionKey; blocks: Block[] }[] } {
  const head: Block[] = [{ t: "name", a: cv.name }];
  if (cv.headline) head.push({ t: "headline", a: cv.headline });
  if (cv.contact.length) head.push({ t: "contact", a: cv.contact.join(" | ") });
  const sec = (title: string, body: Block[]): Block[] => (body.length ? [{ t: "heading", a: title }, ...body] : []);
  const bullets = (l: string[]): Block[] => l.map((x) => ({ t: "bullet", a: x }));
  const body: Record<SectionKey, () => Block[]> = {
    summary: () => sec("PROFESSIONAL SUMMARY", cv.summary ? [{ t: "body", a: cv.summary }] : []),
    experience: () => sec("PROFESSIONAL EXPERIENCE", cv.experience.flatMap((e, i): Block[] => [{ t: "entry", a: e.company, b: e.location, before: i ? 120 : 20 }, { t: "entryTitle", a: e.title, b: e.dates }, ...bullets(e.tech ? [...e.bullets, `Technologies: ${e.tech}`] : e.bullets)])),
    skill: () => sec("CORE SKILLS", cv.skills.map((k): Block => ({ t: "skill", a: k.category ? `${k.category}:` : "", b: (k.category ? " " : "") + k.items }))),
    certificate: () => sec("CERTIFICATIONS", bullets(cv.certifications)),
    project: () => sec("PROJECTS", cv.projects.flatMap((p, i): Block[] => [{ t: "project", a: p.name, b: p.tech, before: i ? 100 : 20 }, ...bullets(p.bullets)])),
    education: () => sec("EDUCATION", cv.education.flatMap((e): Block[] => [{ t: "entry", a: e.school, b: e.location, before: 20 }, { t: "entryTitle", a: e.degree, b: e.dates }, ...bullets(e.bullets)])),
    language: () => sec("LANGUAGES", cv.languages ? [{ t: "body", a: cv.languages }] : []),
  };
  return { head, sections: normalizeSectionOrder(cv.order).map((key) => ({ key, blocks: body[key]() })).filter((x) => x.blocks.length) };
}

/** Düz paragraf blokları (PDF/Word). */
export function cvBlocks(cv: CvDoc): Block[] {
  const { head, sections } = cvParts(cv);
  return [...head, ...sections.flatMap((x) => x.blocks)];
}
