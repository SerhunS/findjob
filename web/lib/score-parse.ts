// İlan metninden yapılandırılmış bilgi: bölümler (gerekli/tercih), istenen yıl, eğitim düzeyi, dil. Kural tabanlı, saf fonksiyonlar.
import { segmentAd, sentenceSection, type AdSection } from "./ad-sections";
import { norm } from "./seniority";

export type SectionKind = "required" | "preferred" | "other";
/** kind: eski üç sınıf (yıl/eğitim/dil ayrıştırıcıları); section: ayrıntılı bölüm (beceri çıkarımı, lib/ad-skills.ts). */
export type Segment = { text: string; kind: SectionKind; section: AdSection };

// Cümle içi tercih işareti bölümü ezer ("tercihen Docker" tercih, "zorunlu" gerekli).
const PREF = /(tercih sebebi|tercih nedeni|tercih edilen\w*|tercihen|nice[- ]to[- ]haves?|bonus|preferred|good to have|desired|desirable|^ideally|a plus|is a plus|are a plus|avantaj\w*|pluses|arti(?:dir| olur| sayilir)?\b)/;
const MUST = /\b(zorunlu\w*|mandatory|required|must|olmazsa olmaz|sart\w*)\b/;

const SENTENCE_SPLIT = /\n+|(?<=[.!?;])\s+(?=[A-ZÇĞİÖŞÜ0-9•*-])/;

/** Açıklamayı bölüm başlıklarına (lib/ad-sections.ts) ve cümle işaretlerine göre parçalar. */
export function splitSegments(description: string): Segment[] {
  const out: Segment[] = [];
  for (const b of segmentAd(description)) for (const line of b.lines) pushSentences(out, line.replace(/^[\s•*\-–·#>]+/, ""), b.section);
  return out;
}

const KIND: Record<AdSection, SectionKind> = { requirements: "required", preferred: "preferred", about: "other", duties: "other", benefits: "other", legal: "other", other: "other", body: "other" };

function pushSentences(out: Segment[], text: string, block: AdSection) {
  for (const s of text.split(SENTENCE_SPLIT)) {
    const t = s.trim();
    if (t.length < 2) continue;
    const n = norm(t);
    let section = sentenceSection(t, block);
    // Hakkımızda/yan hak/hukuki cümlede işaretler bölümü ezmez.
    if (section !== "about" && section !== "benefits" && section !== "legal") {
      if (PREF.test(n)) section = "preferred";
      else if (MUST.test(n) && section !== "preferred") section = "requirements";
    }
    out.push({ text: t, kind: KIND[section], section });
  }
}

// ---- İstenen deneyim yılı ----
const NUM_WORD: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, sekiz: 8, dokuz: 9 };
const NUM = String.raw`(\d{1,2}|${Object.keys(NUM_WORD).join("|")})`;
const YEAR = String.raw`(?:years?|yrs?|yil\w*|sene\w*)`;
const YEARS_RE = new RegExp(String.raw`(?<![\d.])${NUM}\s*(?:\+|plus)?\s*(?:(?:-|to|ile|or)\s*${NUM}\s*)?\+?\s*${YEAR}\b`, "g");
const EXP_NEAR = /(experience|experienced|deneyim\w*|tecrube\w*|professional|industry|background|calisma|work(?:ing)? as)/;
const NOT_EXP = /\b(years? old|yasinda|yas|ago|once|since|kurulus\w*|founded|established|history|yildir)\b/;

const num = (s: string) => NUM_WORD[s] ?? Number(s);

/** İlanın istediği asgari deneyim yılı; yoksa null. Tercih cümleleri sayılmaz; en yüksek asgari yıl alınır ("3-5 yıl" -> 3). Deneyim sözcüğü yakında olmalı. */
export function requiredYears(segments: Segment[]): number | null {
  let best: number | null = null;
  for (const seg of segments) {
    if (seg.kind === "preferred") continue;
    const n = norm(seg.text);
    for (const m of n.matchAll(YEARS_RE)) {
      const around = n.slice(Math.max(0, (m.index ?? 0) - 40), (m.index ?? 0) + m[0].length + 40);
      if (!EXP_NEAR.test(around) || NOT_EXP.test(n.slice(m.index ?? 0, (m.index ?? 0) + m[0].length + 12))) continue;
      const lo = num(m[1]);
      if (lo > 25) continue;
      best = Math.max(best ?? 0, lo);
    }
  }
  return best;
}

// ---- Eğitim ----
export const EDU_LEVELS = ["Lise", "Ön lisans", "Lisans", "Yüksek lisans", "Doktora"] as const;
const EDU: [number, RegExp][] = [
  [4, /\b(phd|ph\.?d|doktora|doctorate|doctoral)\b/],
  [3, /\b(yuksek lisans|master'?s?|masters degree|msc|m\.sc|mba)\b/],
  [1, /\b(on ?lisans\w*|associate'?s? degree|associate degree|myo|meslek yuksek ?okul\w*|meslek yuksekokul\w*|yuksekokul\w*)\b/],
  [2, /\b(lisans\w*|bachelor'?s?|bsc|b\.sc|undergraduate|university degree|universite mezun\w*|4 yillik|dort yillik|bolumlerinden mezun\w*|lisans mezun\w*)\b/],
  [0, /\b(lise mezun\w*|high school|lise\w*|meslek lise\w*)\b/],
];

/** Metindeki en yüksek eğitim düzeyi (0 lise .. 4 doktora); yoksa null. "yüksek lisans" içindeki "lisans" ayrıca sayılmaz. */
export function eduLevels(text: string): number[] {
  const n = norm(text);
  const out: number[] = [];
  let rest = n;
  for (const [lvl, re] of EDU) {
    if (re.test(rest)) {
      out.push(lvl);
      rest = rest.replace(new RegExp(re.source, "g"), " ");
    }
  }
  return out;
}

/** İlanın istediği asgari eğitim: cümle başına en düşük düzey ("Lisans veya yüksek lisans" -> lisans), cümleler arasında en yüksek. */
export function requiredEducation(segments: Segment[]): number | null {
  let best: number | null = null;
  for (const seg of segments) {
    if (seg.kind === "preferred") continue;
    const n = norm(seg.text);
    if (!/(mezun|degree|diploma|bolum|lisans|graduate|education|egitim|phd|doktora|master|myo|yuksekokul|yuksek okul|lise)/.test(n)) continue;
    const lv = eduLevels(seg.text);
    if (!lv.length || /\b(ogrenci\w*|student\w*|currently|devam eden)\b/.test(n)) continue;
    best = Math.max(best ?? 0, Math.min(...lv));
  }
  return best;
}

/** Kullanıcının eğitim kaydından düzey; belirsizse null. shortcut: devam eden öğrenci de o düzeyi taşır sayılır. */
export function userEducationLevel(degree: string, school = ""): number | null {
  const lv = eduLevels(degree);
  if (lv.length) return Math.max(...lv);
  const n = norm(`${degree} ${school}`);
  if (/(muhendis|engineer|computer|bilgisayar|science|fen |fakulte|faculty|department|bolum|universit|bilisim)/.test(n)) return 2;
  return null;
}

// ---- Diller ----
export const LANGS: { id: string; label: string; re: RegExp }[] = [
  { id: "tr", label: "Türkçe", re: /\b(turkce\w*|turkish)\b/ },
  { id: "en", label: "İngilizce", re: /\b(ingilizce\w*|english)\b/ },
  { id: "de", label: "Almanca", re: /\b(almanca\w*|german|deutsch)\b/ },
  { id: "fr", label: "Fransızca", re: /\b(fransizca\w*|french)\b/ },
  { id: "ar", label: "Arapça", re: /\b(arapca\w*|arabic)\b/ },
  { id: "ru", label: "Rusça", re: /\b(rusca\w*|russian)\b/ },
  { id: "es", label: "İspanyolca", re: /\b(ispanyolca\w*|spanish)\b/ },
];
export const langLabel = (id: string) => LANGS.find((l) => l.id === id)?.label ?? id;
/** Dil adı (profilde yazıldığı gibi) -> kimlik; bilinmiyorsa null. */
export const langId = (name: string): string | null => {
  const n = norm(name);
  return LANGS.find((l) => l.re.test(n))?.id ?? null;
};

const LANG_CTX = /(fluent|proficien\w*|bilgisi|bilen|seviyesinde|iyi derecede|ileri|advanced|native|konus\w*|yazili|sozlu|fluency|written|spoken|verbal|required|gerekli|zorunlu|speaker|communicat\w*|iletisim|knowledge|command|skills?)/;

/** İlanın açıkça istediği diller (tercih cümleleri hariç, "bilgisi/fluent/zorunlu" gibi bağlamla). */
export function requiredLanguages(segments: Segment[]): string[] {
  const out = new Set<string>();
  for (const seg of segments) {
    if (seg.kind === "preferred") continue;
    const n = norm(seg.text);
    if (!LANG_CTX.test(n)) continue;
    for (const l of LANGS) if (l.re.test(n)) out.add(l.id);
  }
  return [...out];
}

// ---- İlan dili ----
const TR_WORDS = new Set(["ve", "ile", "icin", "bir", "bu", "olarak", "deneyim", "sahip", "tercihen", "arayis", "ekibimize", "gelistirme", "bilgisi", "veya", "yetenek", "sorumluluklar", "aranan", "nitelikler"]);
const EN_WORDS = new Set(["the", "and", "with", "for", "you", "our", "will", "experience", "team", "work", "we", "are", "of", "to", "in", "skills", "requirements", "responsibilities"]);
const DE_WORDS = new Set(["und", "der", "die", "das", "mit", "fur", "wir", "sie", "ein", "eine", "erfahrung"]);

/** Metnin dili (tr/en/de) ya da belirsizse null. */
export function textLang(text: string): "tr" | "en" | "de" | null {
  const words = norm(text.slice(0, 3000)).split(/[^a-z]+/);
  const count = (set: Set<string>) => words.filter((w) => set.has(w)).length;
  const c = { tr: count(TR_WORDS), en: count(EN_WORDS), de: count(DE_WORDS) };
  const [[lang, n], [, second]] = (Object.entries(c) as ["tr" | "en" | "de", number][]).sort((a, b) => b[1] - a[1]);
  return n >= 2 && n > second ? lang : null;
}
