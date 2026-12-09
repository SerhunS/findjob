import { norm } from "./seniority";
import type { Field } from "./taxonomy";

// Başlık kuralları (norm sonrası: küçük harf, aksansız, Türkçe ı/İ -> i).
// Sıra yalnızca çıktı sırasını belirler; her alan bağımsız denenir.
const RULES: [Field, RegExp][] = [
  ["fullstack", /\b(full ?stack|fullstack)\b/],
  ["backend", /(\b(back ?end|server side|java|golang|go (developer|engineer)|node\.?js|php|dotnet|ruby|rails|spring|django|laravel|python (developer|engineer|gelistirici))\b|c#|\.net\b)/],
  ["frontend", /\b(front ?end|react|angular|vue|next ?js|javascript|typescript|ui (developer|engineer)|web (developer|gelistirici|developer))\b/],
  ["mobile", /\b(mobile|mobil|ios|android|react native|flutter|swift|kotlin)\b/],
  ["devops", /\b(devops|sre|site reliability|kubernetes|infrastructure|ci ?cd|cloud (engineer|architect|developer|muhendis\w*|devops|platform)|bulut)\b/],
  ["network", /\b(network|sysadmin|(systems?|sistem) (administrator|yonetici\w*|muhendis\w*|uzman\w*|destek)|ag (muhendis\w*|yonetici\w*|uzman\w*)|cisco|ccna|noc|telekom\w*)\b/],
  ["security", /\b(cyber\w*|siber|infosec|appsec|pentest\w*|penetration|bilgi guvenlig\w*|(information|application|cloud|network|product) security|security (engineer|analyst|architect|researcher|specialist))\b/],
  ["data", /\b(data|veri|machine learning|ai|ml|llm|nlp|yapay zeka|analytics|etl|scientist)\b/],
  ["embedded", /\b(embedded|firmware|gomulu|fpga|rtos|microcontroller|mikro\w+)\b/],
  ["qa", /\b(qa|quality assurance|sdet|tester|yazilim test\w*|test (engineer|automation|analyst|muhendis\w*|uzman\w*|otomasyon\w*))\b/],
  ["game", /\b(game|gameplay|oyun|unreal|unity (developer|engineer))\b/],
  ["it_support", /\b(it support|help ?desk|service desk|desktop support|technical support|teknik destek|bilgi islem)\b/],
];

// Alan belirtmeyen genel yazılım unvanları.
const GENERIC = /\b(software|developer|programmer|yazilim|bilgisayar muhendis\w*|computer engineer\w*|gelistirici|programci)\b/;
// "Data Entry" gibi veri alanı sayılmayacak unvanlar.
const NOT_TECH = /\b(data entry|veri giris\w*)\b/;

// Saha/teknik servis unvanları ("Mobil Teknisyen", "Kamyon-Mekanik"): "mobil" uygulama değil gezici anlamında; açık bir uygulama sözcüğü yoksa Mobil alanı atanmaz.
const FIELD_TECH = /\b(teknisyen\w*|technician\w*|mekanik\w*|mechanic\w*|usta\w*|servis (eleman\w*|personel\w*))\b/;
const APP_WORD = /\b(ios|android|flutter|react native|swift|kotlin|uygulama\w*|app|apps|developer|gelistirici|programci)\b/;

const clean = (s: string) => norm(s).replace(/[-_/()|,:;]/g, " ");

// Yazılım dışı mühendislik/teknik dalları (norm sonrası). "makine öğrenmesi" makine mühendisliği değildir.
const NON_SOFTWARE_BRANCH = /\b(gida|makine(?! ogren)|mekanik|elektrik\w*|elektronik|insaat|endustri\w*|kimya\w*|maden|tekstil|cevre|harita|bakim|uretim|vardiya|kalite|food|mechanical|electrical|electronics?|civil|industrial|chemical|mining|textile|environmental|geomatics?|maintenance|manufacturing)\b/;
// Açık yazılım/BT sözcüğü varsa yukarıdakiler yazılım rolünü dışlamaz ("Gömülü Yazılım Mühendisi", "Endüstri 4.0 Yazılım Geliştirici", "Yazılım Kalite Mühendisi").
const SOFTWARE_ANCHOR = /\b(yazilim\w*|software|firmware|developer|gelistirici|programci|programmer|devops|sre|backend|back end|frontend|front end|fullstack|full stack|siber|cyber|bilgi (islem|guvenligi)|veri|data|yapay zeka|qa|sdet|it)\b/;

/** Yazılım dışı bir mühendislik/teknik unvan mı ("Elektrik Elektronik Mühendisi", "Gıda Mühendisi", "Elektronik Tasarım Mühendisi (PCB)")? Açık yazılım/BT sözcüğü taşıyanlar değildir. Meslek etiketlerinde de kullanılır. */
export function isNonSoftwareEngineering(text: string): boolean {
  const t = clean(text);
  return NON_SOFTWARE_BRANCH.test(t) && !SOFTWARE_ANCHOR.test(t);
}

// shortcut: kural tabanlı; "Member of Technical Staff" gibi alansız unvanlar tespit edilmez, kalite oylarla düzelir (F5).
export function detectFields(title: string, description = ""): Field[] {
  const t = clean(title);
  if (NOT_TECH.test(t) || isNonSoftwareEngineering(title)) return [];
  const notApp = FIELD_TECH.test(t) && !APP_WORD.test(t);
  const fromTitle = RULES.filter(([f, re]) => !(f === "mobile" && notApp) && re.test(t)).map(([f]) => f);
  if (fromTitle.length) return fromTitle.slice(0, 3);
  if (!GENERIC.test(t)) return [];
  // Genel unvan: açıklamadaki sık geçen terimlere bak; yoksa backend + fullstack varsay.
  const d = clean(description).slice(0, 4000);
  const scored = RULES.map(([f, re]) => [f, d.match(new RegExp(re.source, "g"))?.length ?? 0] as const)
    .filter(([f, n]) => n >= 2 && f !== "fullstack")
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([f]) => f);
  return scored.length ? scored : ["backend", "fullstack"];
}

// Teknik olmayan rol sözcükleri (satış, pazarlama, İK, finans, hukuk, müşteri başarısı...). "AI Transformation" gibi
// terimler alan kuralına takıldığı için unvandaki bu sözcükler ilanı eler; açıkça teknik bir unvanla birlikteyse kalır.
const NON_TECH_ROLE = new RegExp(
  String.raw`\b(sales|account (executive|manager|director|representative|owner)|executive|marketing|brand|social media|copywriter|content (writer|creator|marketing)|public relations|go to market|gtm|human resources|hr|ik|insan kaynaklari|recruit\w*|talent|people (partner|operations)|financ\w*|finans\w*|accountant|accounting|muhasebe\w*|audit\w*|tax|payroll|bordro|legal|counsel|attorney|paralegal|hukuk\w*|compliance|customer success|business development|partnerships?|procurement|satin alma|satis\w*|pazarlama|musteri (temsilci\w*|iliskileri|hizmetleri)|office manager|administrative assistant|community manager)\b`,
);
const CLEAR_TECH = /\b(software (engineer|developer|architect)\w*|developer|programmer|programci|gelistirici|yazilim (muhendis\w*|uzman\w*)|back ?end|front ?end|full ?stack|devops|sre|qa|sdet|data (engineer|scientist)|machine learning (engineer|scientist|developer)|(security|test|platform|infrastructure) engineer)\b/;
const ENGINEERISH = /(engineer|muhendis|architect|developer)/;

export type TitleClass = "tech" | "non_tech" | "ambiguous";

/** ambiguous: teknik olmayan sözcük + mühendis unvanı ("Sales Engineer, Data"); yapay zekâ varsa o karar verir, yoksa elenir. */
export function classifyTitle(title: string, description = ""): TitleClass {
  if (!detectFields(title, description).length) return "non_tech";
  const t = clean(title);
  if (!NON_TECH_ROLE.test(t) || CLEAR_TECH.test(t)) return "tech";
  return ENGINEERISH.test(t) ? "ambiguous" : "non_tech";
}

export const isTechJob = (title: string, description = ""): boolean => classifyTitle(title, description) === "tech";

/** Mühendislik unvanı (alanı belirsiz olabilir: "Makine Mühendisi"); satış/pazarlama/İK vb. sözcük taşıyan "Sales Engineer" sayılmaz. Toplayıcı bunları saklamaya devam eder; yazılım profillerine gösterilmez (alanı boş, lib/job-query). */
export const isEngineeringJob = (title: string): boolean => {
  const t = clean(title);
  return ENGINEERISH.test(t) && (!NON_TECH_ROLE.test(t) || CLEAR_TECH.test(t));
};
