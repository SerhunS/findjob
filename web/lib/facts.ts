// "Gerçekler": her tür için basit alan tanımı. Form, doğrulama ve liste özeti aynı tanımdan çıkar.
export const FACT_KIND_LIST = [
  { kind: "contact", label: "İletişim ve başlık", add: "İletişim ve başlık ekle", edit: "İletişimi düzenle" },
  { kind: "summary", label: "Özet", add: "Özet ekle", edit: "Özeti düzenle" },
  { kind: "experience", label: "Deneyim", add: "Deneyim ekle" },
  { kind: "education", label: "Eğitim", add: "Eğitim ekle" },
  { kind: "project", label: "Proje", add: "Proje ekle" },
  { kind: "skill", label: "Beceri", add: "Beceri ekle" },
  { kind: "certificate", label: "Sertifika", add: "Sertifika ekle" },
  { kind: "language", label: "Dil", add: "Dil ekle" },
  { kind: "link", label: "Bağlantı", add: "Bağlantı ekle" },
] as const;
export type FactKind = (typeof FACT_KIND_LIST)[number]["kind"];

type Spec = { key: string; label: string; type: "text" | "month" | "textarea" | "lines" | "list" | "url"; required?: boolean; max?: number; hint?: string };
const t = (key: string, label: string, required = false, max = 120): Spec => ({ key, label, type: "text", required, max });

export const FACT_SPECS: Record<FactKind, Spec[]> = {
  // CV şablonunun üst bloğu: başlık altında "Şehir, Ülke | telefon | e-posta | bağlantılar".
  contact: [
    t("headline", "Başlık (ör. Computer Engineer)", false, 60),
    t("location", "Konum (ör. Izmir, Turkey)", false, 60),
    t("phone", "Telefon", false, 30),
    t("email", "E-posta", false, 80),
  ],
  summary: [{ key: "text", label: "Özet", type: "textarea", required: true, max: 600 }],
  experience: [
    t("company", "Şirket", true),
    t("location", "Konum (ör. Izmir, Turkey)", false, 60),
    t("title", "Pozisyon", true),
    { key: "start", label: "Başlangıç", type: "month", required: true },
    { key: "end", label: "Bitiş", type: "month", hint: "Sürüyorsa boş bırak." },
    { key: "bullets", label: "Yaptıkların", type: "lines", max: 300, hint: "Her satıra bir madde." },
    { key: "tech", label: "Teknolojiler", type: "list", max: 40, hint: "Virgülle ayır; CV'de maddelerin altında “Technologies” satırı olur." },
  ],
  education: [
    t("school", "Okul", true),
    t("location", "Konum (ör. Manisa, Turkey)", false, 60),
    t("degree", "Bölüm / derece", true),
    { key: "start", label: "Başlangıç", type: "month" },
    { key: "end", label: "Bitiş", type: "month", hint: "Sürüyorsa boş bırak." },
    t("gpa", "GPA / ortalama", false, 20),
    t("note", "Ek bilgi (burs, onur, derece…)"),
  ],
  project: [
    t("name", "Proje adı", true),
    { key: "tech", label: "Teknolojiler", type: "list", max: 40, hint: "Virgülle ayır; CV'de adın sağında görünür." },
    { key: "description", label: "Açıklama", type: "textarea", max: 500 },
    { key: "bullets", label: "Maddeler", type: "lines", max: 300, hint: "Her satıra bir madde." },
    { key: "url", label: "Bağlantı", type: "url" },
  ],
  skill: [t("category", "Grup (ör. Diller)"), { key: "items", label: "Beceriler", type: "list", required: true, max: 60, hint: "Virgülle ayır." }],
  certificate: [t("name", "Sertifika", true), t("issuer", "Veren kurum"), { key: "date", label: "Tarih", type: "month" }],
  language: [t("name", "Dil", true, 40), t("level", "Düzey (ör. B2, ana dil)", false, 40)],
  link: [t("label", "Ad (ör. GitHub)", true, 60), { key: "url", label: "Adres", type: "url", required: true }],
};

/** Kullanıcı başına tek kayıt olan türler: doluysa yeni eklenmez, düzenlenir. */
export const SINGLE_KINDS: readonly string[] = ["summary", "contact"];

export const isFactKind = (k: unknown): k is FactKind => FACT_KIND_LIST.some((x) => x.kind === k);
export const kindLabel = (k: string) => FACT_KIND_LIST.find((x) => x.kind === k)?.label ?? k;

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const MAX_BULLETS = 12;
const MAX_ITEMS = 30;

export type FactData = Record<string, string | string[]>;

/** Ham form değerlerini doğrular ve jsonb'ye yazılacak veriyi üretir. İstemciye güvenilmez. */
export function parseFact(kind: FactKind, raw: Record<string, string>): { data: FactData } | { error: string } {
  const data: FactData = {};
  for (const s of FACT_SPECS[kind]) {
    const v = (raw[s.key] ?? "").replace(/\r\n/g, "\n").trim();
    if (!v) {
      if (s.required) return { error: `“${s.label}” boş bırakılamaz.` };
      if (s.type === "lines" || s.type === "list") data[s.key] = [];
      else data[s.key] = "";
      continue;
    }
    if (s.type === "month") {
      if (!MONTH_RE.test(v)) return { error: `“${s.label}” için geçerli bir ay seç.` };
      data[s.key] = v;
    } else if (s.type === "url") {
      let ok = false;
      try {
        ok = ["http:", "https:"].includes(new URL(v).protocol);
      } catch {}
      if (!ok || v.length > 300) return { error: `“${s.label}” http:// veya https:// ile başlayan geçerli bir adres olmalı.` };
      data[s.key] = v;
    } else if (s.type === "lines" || s.type === "list") {
      const parts = (s.type === "lines" ? v.split("\n") : v.split(/[,\n]/)).map((x) => x.trim()).filter(Boolean);
      const limit = s.type === "lines" ? MAX_BULLETS : MAX_ITEMS;
      if (parts.length > limit) return { error: `“${s.label}” en fazla ${limit} madde olabilir.` };
      if (parts.some((p) => p.length > (s.max ?? 120))) return { error: `“${s.label}” maddeleri en fazla ${s.max ?? 120} karakter olabilir.` };
      data[s.key] = parts;
    } else {
      if (v.length > (s.max ?? 120)) return { error: `“${s.label}” en fazla ${s.max ?? 120} karakter olabilir.` };
      data[s.key] = v;
    }
  }
  const start = data.start,
    end = data.end;
  if (typeof start === "string" && typeof end === "string" && start && end && end < start) return { error: "Bitiş, başlangıçtan önce olamaz." };
  return { data };
}

const str = (v: unknown) => (typeof v === "string" ? v : "");
const arr = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const range = (d: Record<string, unknown>) => [str(d.start), str(d.end) || (str(d.start) ? "devam" : "")].filter(Boolean).join(" – ");

/** Liste satırı: başlık + ikinci satır. */
export function factSummary(kind: string, data: unknown): { title: string; sub: string } {
  const d = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  switch (kind) {
    case "contact":
      return { title: str(d.headline) || str(d.location) || "İletişim", sub: [str(d.location), str(d.phone), str(d.email)].filter((x) => x && x !== str(d.headline)).join(" · ") };
    case "summary":
      return { title: str(d.text).slice(0, 90), sub: "" };
    case "experience":
      return { title: `${str(d.title)} · ${str(d.company)}`, sub: range(d) };
    case "education":
      return { title: `${str(d.degree)} · ${str(d.school)}`, sub: [range(d), str(d.gpa) && `GPA ${str(d.gpa)}`].filter(Boolean).join(" · ") };
    case "project":
      return { title: str(d.name), sub: str(d.description).slice(0, 90) };
    case "skill":
      return { title: arr(d.items).join(", "), sub: str(d.category) };
    case "certificate":
      return { title: str(d.name), sub: [str(d.issuer), str(d.date)].filter(Boolean).join(" · ") };
    case "language":
      return { title: str(d.name), sub: str(d.level) };
    case "link":
      return { title: str(d.label), sub: str(d.url) };
    default:
      return { title: kind, sub: "" };
  }
}

/** Düzenleme formu için jsonb'yi form metinlerine çevirir. */
export function factToForm(kind: FactKind, data: unknown): Record<string, string> {
  const d = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  const out: Record<string, string> = {};
  for (const s of FACT_SPECS[kind]) {
    const v = d[s.key];
    out[s.key] = Array.isArray(v) ? v.join(s.type === "lines" ? "\n" : ", ") : str(v);
  }
  return out;
}

/** Tür başına kayıt sayısı. */
export function factCounts(kinds: string[]): Record<FactKind, number> {
  const out = Object.fromEntries(FACT_KIND_LIST.map((k) => [k.kind, 0])) as Record<FactKind, number>;
  for (const k of kinds) if (isFactKind(k)) out[k]++;
  return out;
}

/** "Özet ✓ · Deneyim 3 · Eğitim 1 · Beceri 0" */
export function completenessLine(kinds: string[]): string {
  const c = factCounts(kinds);
  return (["summary", "experience", "education", "skill"] as const).map((k) => (k === "summary" ? `Özet ${c.summary ? "✓" : "yok"}` : `${kindLabel(k)} ${c[k]}`)).join(" · ");
}
