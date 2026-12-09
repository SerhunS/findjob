// Kural tabanlı CV ayıklayıcı: düz metni "gerçekler" taslaklarına çevirir. Yalnızca metinde geçen şeyler kullanılır.
// shortcut: e-posta/telefon yalnız üst bloktaki iletişim satırından ayıklanır; yalnız yıl yazılan başlangıç -01, bitiş -12 olur.
import { PLACES, fold as placeFold } from "./places";
import { FACT_KIND_LIST, FACT_SPECS, factToForm, parseFact, type FactData, type FactKind } from "./facts";

export type Draft = { kind: FactKind; data: FactData };
export const MAX_TEXT = 30_000;

/** Türkçe/İngilizce karşılaştırma için: küçük harf, ı/İ -> i (uzunluğu korur). */
export const fold = (s: string) => s.replace(/İ/g, "i").replace(/ı/g, "i").toLowerCase();

/** Taslağı tüm alanları dolu (boş olabilir) bir veriye tamamlar. */
export function mk(kind: FactKind, part: Record<string, string | string[] | undefined>): Draft {
  const data: FactData = {};
  for (const s of FACT_SPECS[kind]) {
    const v = part[s.key];
    data[s.key] = v ?? (s.type === "lines" || s.type === "list" ? [] : "");
  }
  return { kind, data };
}

/** Kopya denetimi için normalize edilmiş anahtar (parseFact çıktısı üzerinden). */
export function factKey(kind: FactKind, data: unknown): string {
  const p = parseFact(kind, factToForm(kind, data));
  const d = "data" in p ? p.data : (data as FactData);
  return kind + "|" + fold(JSON.stringify(d)).replace(/\s+/g, " ");
}

// ---- Bölümler ----
type Section = FactKind | "links" | "other";
const HEADINGS = new Map<string, Section>();
const H = (s: Section, ...names: string[]) => names.forEach((n) => HEADINGS.set(fold(n), s));
H("summary", "özet", "profil", "hakkımda", "summary", "profile", "about me", "about", "objective", "professional summary", "career objective", "kariyer hedefi", "profesyonel özet");
H("experience", "deneyim", "deneyimler", "iş deneyimi", "iş deneyimleri", "iş tecrübesi", "tecrübe", "çalışma geçmişi", "experience", "work experience", "work history", "professional experience", "employment", "employment history", "professional background", "career history", "iş deneyimim", "profesyonel deneyim", "çalışma deneyimi");
H("education", "eğitim", "eğitim bilgileri", "eğitim durumu", "education", "academic background", "education and training");
H("project", "projeler", "projelerim", "kişisel projeler", "projects", "personal projects", "selected projects");
H("skill", "yetenekler", "beceriler", "teknik beceriler", "teknik yetenekler", "yetkinlikler", "skills", "technical skills", "key skills", "core competencies", "tools and technologies", "core skills", "core skill", "skills and tools", "skills tools", "technical proficiencies", "technologies", "teknik yetkinlikler", "temel yetkinlikler", "temel beceriler");
H("certificate", "sertifikalar", "sertifikalar ve kurslar", "kurslar", "certifications", "certificates", "courses", "licenses and certifications");
H("language", "diller", "yabancı dil", "yabancı diller", "dil bilgisi", "languages");
H("links", "bağlantılar", "linkler", "links", "iletişim", "contact", "contact information", "iletişim bilgileri");
H("other", "topluluklar", "kulüpler", "communities", "community", "clubs", "extracurricular activities", "activities", "leadership", "referanslar", "references", "hobiler", "hobbies", "ilgi alanları", "interests", "kişisel bilgiler", "personal information", "personal details", "ödüller", "awards", "yayınlar", "publications", "gönüllülük", "volunteering", "volunteer experience");

const headingOf = (line: string): Section | null => {
  const h = fold(line).replace(/[^\p{L}\s]/gu, " ").replace(/\s+/g, " ").trim();
  return h && h.length <= 40 ? (HEADINGS.get(h) ?? null) : null;
};

const clean = (text: string) =>
  text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.replace(/[ \t ]+/g, " ").trim());

function sectionize(text: string) {
  const head: string[] = [];
  const secs = new Map<Section, string[]>();
  let cur: string[] = head;
  for (const l of clean(text)) {
    const h = l ? headingOf(l) : null;
    if (h) {
      if (!secs.has(h)) secs.set(h, []);
      cur = secs.get(h)!;
    } else cur.push(l);
  }
  return { head, secs };
}

// ---- Tarihler ----
const MONTHS: Record<string, number> = {
  ocak: 1, oca: 1, şubat: 2, şub: 2, subat: 2, mart: 3, nisan: 4, nis: 4, mayis: 5, haziran: 6, haz: 6, temmuz: 7, tem: 7,
  ağustos: 8, ağu: 8, agustos: 8, agu: 8, eylül: 9, eyl: 9, eylul: 9, ekim: 10, eki: 10, kasim: 11, kas: 11, aralik: 12, ara: 12,
  january: 1, jan: 1, february: 2, feb: 2, march: 3, mar: 3, april: 4, apr: 4, may: 5, june: 6, jun: 6, july: 7, jul: 7,
  august: 8, aug: 8, september: 9, sept: 9, sep: 9, october: 10, oct: 10, november: 11, nov: 11, december: 12, dec: 12,
};
const MON = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join("|");
const DT = `(?:\\d{1,2}\\s*[/.]\\s*\\d{1,2}\\s*[/.]\\s*\\d{4}|(?:${MON})\\.?,?\\s*\\d{4}|\\d{1,2}\\s*[/.]\\s*\\d{4}|\\d{4}-\\d{2}(?!\\d)|\\d{4})`;
const PRESENT = "(?:present|current|now|halen|devam ediyor|devam|günümüz|bugün|continuing|ongoing|sürüyor|\\.{2,}|…)";
const RANGE_RE = new RegExp(`(?<![\\d/])(${DT})\\s*(?:-|–|—|\\bto\\b|\\buntil\\b)\\s*(${DT}|${PRESENT})(?![\\d])`);
const DATE_RE = new RegExp(`(?<![\\d/])${DT}(?!\\d)`);
const PRESENT_RE = new RegExp(`^${PRESENT}$`);

function parseTok(tok: string, endOfYear: boolean): string | null {
  const t = tok.trim();
  let y: number, m: number;
  let r: RegExpExecArray | null;
  if ((r = /^(\p{L}+)\.?,?\s*(\d{4})$/u.exec(t))) {
    m = MONTHS[r[1]];
    y = +r[2];
  } else if ((r = /^\d{1,2}\s*[/.]\s*(\d{1,2})\s*[/.]\s*(\d{4})$/.exec(t))) {
    m = +r[1]; // gün.ay.yıl: gün atılır
    y = +r[2];
  } else if ((r = /^(\d{1,2})\s*[/.]\s*(\d{4})$/.exec(t))) {
    m = +r[1];
    y = +r[2];
  } else if ((r = /^(\d{4})-(\d{2})$/.exec(t))) {
    y = +r[1];
    m = +r[2];
  } else if ((r = /^(\d{4})$/.exec(t))) {
    y = +r[1];
    m = endOfYear ? 12 : 1;
  } else return null;
  if (!m || m < 1 || m > 12 || y < 1950 || y > 2100) return null;
  return `${y}-${String(m).padStart(2, "0")}`;
}

const trimSep = (s: string) =>
  s.replace(/\(\s*\)|\[\s*\]/g, " ").replace(/\s+/g, " ").replace(/^[\s|,;:–—-]+|[\s|,;:–—-]+$/g, "").trim();

type Rng = { start: string; end: string; rest: string };
function findRange(line: string): Rng | null {
  const f = fold(line);
  const m = RANGE_RE.exec(f);
  if (!m) return null;
  const start = parseTok(m[1], false);
  const end = PRESENT_RE.test(m[2]) ? "" : parseTok(m[2], true);
  if (!start || end === null) return null;
  return { start, end, rest: trimSep(line.slice(0, m.index) + " " + line.slice(m.index + m[0].length)) };
}

function findDate(line: string): { month: string; rest: string } | null {
  const m = DATE_RE.exec(fold(line));
  const month = m && parseTok(m[0], false);
  return m && month ? { month, rest: trimSep(line.slice(0, m.index) + " " + line.slice(m.index + m[0].length)) } : null;
}

// ---- Yardımcılar ----
const BULLET = /^\s*(?:[-–—•*·▪●○■◦►]\s*|\d{1,2}[.)]\s+)/;
const isBullet = (l: string) => BULLET.test(l) && !findRange(l);
const unbullet = (l: string) => l.replace(BULLET, "").trim();
const cut = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, "").trim() || s.slice(0, n));

const COUNTRIES = new Set([...PLACES.map((p) => placeFold(p.country)), "turkiye", "usa", "u.s.a.", "united states", "uk", "canada", "france", "spain", "italy", "ireland", "sweden", "poland", "switzerland", "belgium", "austria", "portugal", "denmark", "norway", "finland", "uae", "united arab emirates", "almanya", "ingiltere"]);
const CITIES = new Set(PLACES.flatMap((p) => (p.city ? [placeFold(p.city)] : [])));
const COMPANY_SUFFIX = /^(?:inc|ltd|llc|corp|co|gmbh|ag|limited|corporation|a\.ş\.|as|plc|sa|bv)\.?$/i;

/** "Şirket Şehir, Ülke" / "Şirket, Şehir, Ülke" -> ["Şirket", "Şehir, Ülke"]. Ülke tanınmıyorsa satıra dokunmaz (konum boş). */
function splitLocation(s: string): [string, string] {
  const m = /^(.+?)\s*,\s*([\p{L}.' ]{2,30})$/u.exec(s.trim());
  if (!m || !COUNTRIES.has(placeFold(m[2].trim()))) return [s, ""];
  const country = m[2].trim();
  if (m[1].includes(",")) {
    const i = m[1].lastIndexOf(",");
    return [m[1].slice(0, i).trim(), `${m[1].slice(i + 1).trim()}, ${country}`];
  }
  const w = m[1].trim().split(/\s+/);
  for (const n of [2, 1]) if (w.length > n && CITIES.has(placeFold(w.slice(-n).join(" ")))) return [w.slice(0, -n).join(" "), `${w.slice(-n).join(" ")}, ${country}`];
  // shortcut: bilinmeyen şehir tek sözcük sayılır; 3+ sözcükte ve şirket eki değilse atılır, çok sözcüklü bilinmeyen şehirler adda kalır.
  return w.length > 2 && !COMPANY_SUFFIX.test(w[w.length - 1]) ? [w.slice(0, -1).join(" "), `${w[w.length - 1]}, ${country}`] : [w.join(" "), country];
}
const stripLocation = (s: string) => splitLocation(s)[0];
const locationOf = (lines: string[]) => lines.map((l) => splitLocation(l)[1]).find(Boolean) ?? "";

const CONT_END = /[,;:(/&–-]$|\b(?:and|or|with|for|to|of|in|the|a|on|by|from|than|into|over|across|as|using|via)$/i;
/** PDF satır kırılmalarını birleştirir: madde sürerken küçük harf/"(" ile başlayan ya da önceki satırı devam eden noktalama/bağlaçla biten satır öncekine eklenir. */
// shortcut: büyük harfle başlayan, noktalamasız kırılmalar (önceki satır sözcükle biter) birleşmez.
function joinWraps(lines: string[]): string[] {
  const out: string[] = [];
  let inBullet = false;
  for (const l of lines) {
    const prev = out[out.length - 1];
    if (l && inBullet && prev && !isBullet(l) && !findRange(l) && (/^[\p{Ll}(\[]/u.test(l) || CONT_END.test(prev))) out[out.length - 1] = prev + " " + l;
    else {
      out.push(l);
      inBullet = !!l && isBullet(l);
    }
  }
  return out;
}

/** Üst düzey ayırıcılarla böler (parantez içi bölünmez). */
function splitTop(s: string, seps: string): string[] {
  const out: string[] = [];
  let depth = 0, cur = "";
  for (const ch of s) {
    if ("([".includes(ch)) depth++;
    else if (")]".includes(ch)) depth = Math.max(0, depth - 1);
    if (depth === 0 && seps.includes(ch)) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}

const PIECE_SPLIT = /\s+[|·•@]\s+|\s*\|\s*|\s+[-–—]\s+|\s+at\s+/i;
const pieces = (lines: string[]) => {
  const p = lines.flatMap((l) => unbullet(l).split(PIECE_SPLIT)).map((x) => x.trim()).filter(Boolean);
  return p.length === 1 ? splitTop(p[0], ",") : p;
};

const kw = (words: string[]) => new RegExp(fold(words.join("|")));
const TITLE_KW = kw(["engineer", "developer", "mühendis", "uzman", "destek", "support", "specialist", "manager", "analyst", "analist", "intern", "stajyer", "yönetici", "geliştirici", "tester", "designer", "tasarımcı", "consultant", "danışman", "assistant", "asistan", "lead", "teknisyen", "temsilci", "representative", "officer", "architect", "coordinator", "koordinatör", "programmer", "yazılımcı", "administrator", "director", "müdür", "scientist", "researcher", "araştırmacı", "trainee", "operator", "operatör", "sorumlu"]);
const COMPANYISH = /danışmanlık|consulting|a\.ş|\bltd|\binc\b|\bllc\b|gmbh|\bcorp|şti\b/;
const SCHOOL_KW = kw(["universit", "üniversite", "college", "lise", "high school", "institute", "enstitü", "okul", "school", "akademi", "academy", "fakülte", "faculty"]);
const DEGREE_KW = kw(["engineering", "mühendisliği", "mühendislik", "bachelor", "master", "lisans", "b.sc", "bsc", "m.sc", "msc", "ph.d", "doktora", "science", "bilgisayar", "computer", "bölüm", "department", "diploma", "associate", "önlisans", "degree", "program"]);

type Entry = { head: string[]; range: Rng | null; body: string[] };

/** Tarih aralığı içeren satırlar giriş başlangıcıdır; öncesindeki en çok 2 başlık satırı girişe aittir. */
function entriesByDate(lines: string[]): Entry[] {
  const anchors = lines.flatMap((l, i) => (findRange(l) ? [i] : []));
  const starts = anchors.map((a, k) => {
    const lo = k ? anchors[k - 1] + 1 : 0;
    let s = a;
    // Tarih satırı zaten iki parça (şirket + pozisyon) içeriyorsa önceki satırlar önceki girişin gövdesidir.
    if (pieces([findRange(lines[a])!.rest]).length >= 2) return s;
    while (s > lo && a - s < 2 && lines[s - 1] && !isBullet(lines[s - 1])) s--;
    return s;
  });
  return anchors.map((a, k) => {
    const range = findRange(lines[a])!;
    const head = [...lines.slice(starts[k], a), range.rest].filter(Boolean);
    const body = lines.slice(a + 1, k + 1 < anchors.length ? starts[k + 1] : undefined);
    if (!head.length) {
      // Tarih önde, şirket/pozisyon sonraki satırlarda.
      const take: string[] = [];
      while (take.length < 2 && body[0] && !isBullet(body[0])) take.push(body.shift()!);
      head.push(...take);
    }
    return { head, range, body };
  });
}

function bullets(body: string[]): string[] {
  const out = body.filter(Boolean).map((l) => unbullet(l).replace(/\s+/g, " "));
  return [...new Set(out.filter(Boolean))].slice(0, 12).map((x) => cut(x, 300));
}

// ---- Tür tür ayıklama ----
function experience(lines: string[]): Draft[] {
  return entriesByDate(joinWraps(lines)).map((e) => {
    const p = pieces(e.head.map(stripLocation)).slice(0, 3);
    const location = locationOf(e.head);
    const hits = p.flatMap((x, i) => (TITLE_KW.test(fold(x)) ? [i] : []));
    const ti = hits.find((i) => !COMPANYISH.test(fold(p[i]))) ?? hits[0] ?? -1; // "Danışmanlık A.Ş." şirkettir, pozisyon değil
    let company = "", title = "";
    if (ti >= 0) {
      title = p[ti];
      company = p.find((_, i) => i !== ti) ?? "";
    } else if (p.length === 1) company = p[0];
    else [company = "", title = ""] = p;
    return mk("experience", { company: cut(company, 120), location: cut(location, 60), title: cut(title, 120), start: e.range!.start, end: e.range!.end, bullets: bullets(e.body) });
  });
}

const GPA = /(?:gpa|gano|cgpa|not ortalamasi|not ortalaması)\s*[:\-]?\s*\d(?:[.,]\d{1,2})?(?:\s*\/\s*\d(?:[.,]\d{1,2})?)?/i;

function education(lines: string[]): Draft[] {
  lines = joinWraps(lines);
  let entries = entriesByDate(lines);
  if (!entries.length) {
    // Tarihsiz: okul sözcüğü geçen her satır bir giriştir.
    const anchors = lines.flatMap((l, i) => (l && !isBullet(l) && SCHOOL_KW.test(fold(l)) ? [i] : []));
    entries = anchors.map((a, k) => ({ head: [lines[a]], range: null, body: lines.slice(a + 1, anchors[k + 1]) }));
  }
  return entries.map((e) => {
    const all = [...e.head, ...e.body.filter(Boolean).slice(0, 2)];
    const gpa = all.map((l) => GPA.exec(l)?.[0]).find(Boolean) ?? "";
    const strip = (l: string) => stripLocation(trimSep(l.replace(GPA, " ")));
    const location = locationOf([...e.head, ...e.body.filter(Boolean).slice(0, 2)].map((l) => trimSep(l.replace(GPA, " "))));
    const hp = pieces(e.head.map(strip));
    const bp = pieces(e.body.filter(Boolean).slice(0, 2).map(strip));
    const pool = [...hp, ...bp].filter(Boolean);
    const school = pool.find((x) => SCHOOL_KW.test(fold(x))) ?? "";
    const rest = pool.filter((x) => x !== school);
    const degree = rest.find((x) => DEGREE_KW.test(fold(x))) ?? rest[0] ?? "";
    return mk("education", { school: cut(school, 120), location: cut(location, 60), degree: cut(degree, 120), start: e.range?.start ?? "", end: e.range?.end ?? "", gpa: cut(gpa.replace(/^\D+/, ""), 20) });
  });
}

const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"']+|\b(?:linkedin\.com\/in|github\.com)\/[^\s<>"']+/gi;
const normUrl = (u: string) => {
  const t = u.replace(/[.,;:)\]]+$/, "");
  return /^https?:\/\//i.test(t) ? t : "https://" + t;
};

const techy = (w: string) => /[A-Z].*[A-Z]|\d|[./+#]/.test(w);
/** "Ad Teknoloji1, Teknoloji2" -> ["Ad", ["Teknoloji1", "Teknoloji2"]]. Virgül yoksa bölünmez. */
function splitTech(s: string, allowEmptyHead: boolean): [string, string[]] {
  const c = s.indexOf(",");
  if (c < 0) return [s, []];
  const w = s.slice(0, c).split(/\s+/).filter(Boolean);
  let k = w.length - 1;
  while (k > (allowEmptyHead ? 0 : 1) && techy(w[k - 1])) k--;
  if (k < 0 || (!allowEmptyHead && k < 1)) return [s, []];
  return [w.slice(0, k).join(" "), [w.slice(k).join(" "), ...splitTop(s.slice(c + 1), ",")]];
}

function projects(lines: string[]): Draft[] {
  lines = joinWraps(lines);
  const blocks: string[][] = [];
  let prev = "";
  let seenNonBullet = false;
  for (const l of lines) {
    if (!l) {
      prev = "";
      continue;
    }
    const b = isBullet(l);
    // Boş satır ve madde imi olmayan PDF'lerde (Canva) her proje "Ad | Tarih" ya da "Ad|" satırıyla başlar.
    const titled = !b && /\|\s*(?:$|\S)/.test(l) && (/\|\s*$/.test(l) || !!findDate(l.slice(l.lastIndexOf("|") + 1))) && (blocks[blocks.length - 1]?.length ?? 0) >= 2;
    const starts = !b && (!blocks.length || !prev || isBullet(prev) || !seenNonBullet || titled);
    if (starts) {
      blocks.push([l]);
      seenNonBullet = true;
    } else blocks[blocks.length - 1]?.push(l);
    prev = l;
    if (b) seenNonBullet = false;
  }
  return blocks.map((bl) => {
    const text = bl.join("\n");
    const url = [...text.matchAll(URL_RE)].map((m) => normUrl(m[0]))[0] ?? "";
    const first = bl[0].replace(URL_RE, " ").replace(/[(\[]\s*[)\]]/g, "").replace(/\s+/g, " ").trim();
    const [name0, ...tail0] = first.split(/\s+[-–—|]\s+|:\s+/);
    // shortcut: teknoloji listesi yalnız başlıkta ve virgülle ayrılmışsa ayrılır; tek teknolojili başlıklar adda kalır.
    const [name, tech] = tail0.length ? [name0, []] : splitTech(name0, false);
    const [sub, tech2] = tail0.length ? splitTech(tail0.join(" – "), true) : ["", []];
    const desc = [sub, (tech.length ? tech : tech2).join(", ") && (tech.length ? tech : tech2).join(", ") + ".", ...bl.slice(1).map((x) => unbullet(x.replace(URL_RE, " ")))].map((x) => x.trim()).filter(Boolean).join(" ");
    return mk("project", { name: cut(trimSep(name), 120), description: cut(desc, 500), url });
  });
}

function skills(lines: string[]): Draft[] {
  const out: Draft[] = [];
  const loose: string[] = [];
  const CAT = /^[^:]{1,60}:\s/;
  const merged: string[] = [];
  for (const raw of lines) {
    const l = unbullet(raw);
    const last = merged.length - 1;
    // PDF'de kırılan "Grup: a, b" satırının devamı öncekine eklenir.
    if (l && !isBullet(raw) && !CAT.test(l) && last >= 0 && CAT.test(merged[last])) merged[last] += " " + l;
    else merged.push(l);
  }
  for (const l of merged) {
    if (!l) continue;
    const m = /^([^:]{1,60}):\s*(.+)$/.exec(l);
    const items = splitTop(m ? m[2] : l, ",;•|·").map((x) => x.replace(/\.$/, "").trim()).filter((x) => x && x.length <= 60);
    if (m) out.push(mk("skill", { category: trimSep(m[1]), items: items.slice(0, 30) }));
    else loose.push(...items);
  }
  for (let i = 0; i < loose.length; i += 30) out.push(mk("skill", { category: "", items: loose.slice(i, i + 30) }));
  return out.filter((d) => (d.data.items as string[]).length);
}

function certificates(lines: string[]): Draft[] {
  return lines
    .map(unbullet)
    .filter((l) => l.length >= 3 && l.length <= 150)
    .map((l) => {
      const d = findDate(l);
      const [name = "", issuer = ""] = pieces([d?.rest ?? l]);
      return mk("certificate", { name: cut(name, 120), issuer: cut(issuer, 120), date: d?.month ?? "" });
    });
}

function languages(lines: string[]): Draft[] {
  const out: Draft[] = [];
  for (const l of lines) {
    for (const it of splitTop(unbullet(l), ",;|•·")) {
      const m = /^([\p{L}][\p{L} .'-]{1,38}?)\s*(?:[(:–—-]\s*(.+?)\)?)?$/u.exec(it);
      if (!m || m[1].trim().split(/\s+/).length > 3) continue;
      out.push(mk("language", { name: m[1].trim(), level: cut((m[2] ?? "").replace(/\)$/, "").trim(), 40) }));
    }
  }
  return out;
}

function links(head: string[], extra: string[], all: string): Draft[] {
  const found = new Map<string, string>();
  const add = (raw: string) => {
    const url = normUrl(raw);
    let u: URL;
    try {
      u = new URL(url);
    } catch {
      return;
    }
    if (url.length > 300) return;
    const host = u.hostname.replace(/^www\./, "");
    if (/(^|\.)github\.com$/.test(host) && u.pathname.split("/").filter(Boolean).length !== 1) return; // depo bağlantısı değil, profil
    const label = /linkedin\.com$/.test(host) ? "LinkedIn" : /github\.com$/.test(host) ? "GitHub" : host;
    found.set(url.toLowerCase().replace(/\/$/, ""), JSON.stringify([label, url]));
  };
  for (const m of [...head, ...extra].join("\n").matchAll(URL_RE)) add(m[0]);
  for (const m of all.matchAll(URL_RE)) if (/linkedin\.com|github\.com/i.test(m[0])) add(m[0]);
  return [...found.values()].map((v) => {
    const [label, url] = JSON.parse(v) as [string, string];
    return mk("link", { label, url });
  });
}

const EMAIL_RE = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;
const PHONE_RE = /\+?\(?\d[\d\s().-]{7,18}\d/;
/** Üst blok: ad, (başlık), "Şehir, Ülke | telefon | e-posta | bağlantılar". Bulunan alanlar doldurulur; bulunmayan boş kalır. */
// shortcut: başlık yalnız ilk satır ad gibiyse (en çok 4 sözcük, rakamsız) ve ikinci satır kısa, e-posta/telefon/adres içermeyen bir satırsa alınır.
function contact(head: string[]): Draft[] {
  const lines = head.filter(Boolean).slice(0, 8);
  const email = lines.map((l) => EMAIL_RE.exec(l)?.[0]).find(Boolean) ?? "";
  const phone = lines.map((l) => PHONE_RE.exec(l.replace(EMAIL_RE, " ").replace(URL_RE, " "))?.[0]).find(Boolean)?.trim() ?? "";
  const parts = lines.flatMap((l) => l.split(/\s*[|·•;]\s*|\s{3,}/)).map((x) => x.trim());
  const location = parts.find((x) => !EMAIL_RE.test(x) && !/\d/.test(x) && /^[\p{L}.' -]{2,30},\s*[\p{L}.' ]{2,30}$/u.test(x) && splitLocation(x)[1]) ?? "";
  const first = lines[0] ?? "";
  const second = lines[1] ?? "";
  const plain = (l: string) => !!l && l.length <= 60 && !/\d|@|https?:|www\.|\|/.test(l) && !splitLocation(l)[1];
  const headline = plain(first) && first.split(/\s+/).length <= 4 && plain(second) ? second : "";
  return email || phone || location ? [mk("contact", { headline: cut(headline, 60), location: cut(location, 60), phone, email: cut(email, 80) })] : [];
}

/** Başlıksız özet: ilk başlıktan önceki bloktaki, iletişim satırı olmayan uzun paragraf (art arda satırlar birleşir). */
// shortcut: paragraf = e-posta/telefon/bağlantı/"|" içermeyen ardışık satırlar; ilk satır en az 5 sözcük, toplam en az 100 karakter; en uzun koşu alınır.
function headParagraph(head: string[]): string[] {
  const runs: string[][] = [];
  let cur: string[] = [];
  for (const l of head) {
    const ok = !!l && !EMAIL_RE.test(l) && !/https?:|www\.|linkedin\.com|github\.com/i.test(l) && !/\|/.test(l) && !PHONE_RE.test(l);
    if (ok && (cur.length || l.split(/\s+/).length >= 5)) cur.push(l);
    else {
      if (cur.length) runs.push(cur);
      cur = ok && l.split(/\s+/).length >= 5 ? [l] : [];
    }
  }
  if (cur.length) runs.push(cur);
  const len = (r: string[]) => r.join(" ").length;
  const best = runs.sort((a, b) => len(b) - len(a))[0];
  return best && len(best) >= 100 ? best : [];
}

function summary(lines: string[]): Draft[] {
  const t = lines.filter(Boolean).map(unbullet).join(" ").trim();
  if (t.length < 20) return [];
  const cap = t.slice(0, 600);
  const sentenceEnd = Math.max(cap.lastIndexOf(". "), cap.lastIndexOf("! "), cap.lastIndexOf("? "));
  return [mk("summary", { text: t.length <= 600 ? t : sentenceEnd > 200 ? cap.slice(0, sentenceEnd + 1) : cut(t, 600) })];
}

/** Metinde tanınan bölüm başlığı sayısı (PDF okuma kalitesi için). */
export function countSections(text: string): number {
  return sectionize(text.slice(0, MAX_TEXT)).secs.size;
}

/** Düz CV metninden gerçek taslakları üretir. Kaydetmez; doğrulama (parseFact) ekleme sırasında yapılır. */
export function extractCvRules(text: string): Draft[] {
  const { head, secs } = sectionize(text.slice(0, MAX_TEXT));
  const get = (s: Section) => secs.get(s) ?? [];
  const drafts = [
    ...contact(head),
    ...summary(get("summary").some(Boolean) ? get("summary") : headParagraph(head)),
    ...experience(get("experience")),
    ...education(get("education")),
    ...projects(get("project")),
    ...skills(get("skill")),
    ...certificates(get("certificate")),
    ...languages(get("language")),
    ...links(head, get("links"), text),
  ];
  const seen = new Set<string>();
  const order = FACT_KIND_LIST.map((k) => k.kind as string);
  return drafts
    .filter((d) => {
      const k = factKey(d.kind, d.data);
      return !seen.has(k) && seen.add(k);
    })
    .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
}
