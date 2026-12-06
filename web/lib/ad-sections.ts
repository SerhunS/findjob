// İlan metnini bölümlere ayırır (TR/EN başlıklar): hakkımızda, görevler, nitelikler, tercih, yan haklar, hukuki. Saf fonksiyon.
// Beceri çıkarımı bölüme göre karar verir (lib/ad-skills.ts): nitelik -> gerekli, tercih -> tercih, görev -> yalnız somut teknoloji, diğerleri yok sayılır.
import { norm } from "./seniority";

export type AdSection = "about" | "duties" | "requirements" | "preferred" | "benefits" | "legal" | "other" | "body";
/** body: hiç başlık bulunmayan ilanın tamamı. other: tanınmayan ya da yalnız bölüm ayıran başlık. */
export type AdBlock = { section: AdSection; heading: string | null; lines: string[] };

// Başlıklar normlanmış (aksansız, küçük harf, kesme işareti atılmış, noktalama boşluk) satıra karşı TAM eşleşir:
// "Requirements gathering and analysis" gibi madde başlık sayılmasın. Sıra önemli: tercih önce (içinde "qualifications" geçer), hukuki sonra.
const MOD = String.raw`(?:(?:key|main|core|your|the|our|ana|temel|genel|diger|ek)\s)?`;
const HEADINGS: [AdSection, RegExp][] = [
  ["preferred", new RegExp(String.raw`^(?:(?:tercih sebebi|tercih nedeni|tercih edilen\w*|tercihen|avantaj\w*|arti(?:lar)?)(?: olan)?(?: nitelik\w*| ozellik\w*| yetkinlik\w*| beceri\w*)?|nice to haves?(?: skills| qualifications)?|bonus(?: points| skills| qualifications)?(?: if you(?: have)?)?|extra credit|(?:preferred|desired|desirable|additional|extra|plus) (?:qualifications|skills|experience|requirements)|preferred|good to have|great to have|pluses|its a plus|ideally|youll stand out)$`)],
  ["legal", new RegExp(String.raw`^(?:equal (?:employment )?opportunit\w*(?: .*)?|eeo(?: .*)?|(?:reasonable )?accommodations?(?: .*)?|(?:recruit\w* |candidate |applicant |job applicant )?privacy(?: .*)?|gizlilik\w*(?: .*)?|kvkk(?: .*)?|kisisel veri\w*(?: .*)?|aydinlatma metni|disclaimer|legal(?: .*)?|diversity(?: .*)?|background (?:checks?|screening)|export control\w*|our commitment to .*|a note on recruiting scams|fraud alert|recruitment fraud.*|compliance|legal notices?)$`)],
  ["benefits", new RegExp(String.raw`^(?:yan haklar\w*|ek haklar\w*|sunulan (?:imkanlar|haklar)\w*|sunduklarimiz|neler sunuyoruz|sundugumuz \w+|calisma kosullari|working conditions|(?:our )?benefits(?: (?:and )?\w+)?(?: we offer)?|perks(?: (?:and )?\w+)?|(?:what|here is what|heres what) we offer|we offer|what youll get|what you get|compensation(?: and benefits)?|total rewards|(?:salary|pay)(?: range)?|why youll love \w+|life at \w+|how well take care of you)$`)],
  ["duties", new RegExp(String.raw`^${MOD}(?:gorev(?:ler)?(?: ve sorumluluk\w*)?|gorev tanimi|rol(?: ve (?:gorev|sorumluluk\w*))?|sorumluluk\w*(?: ve gorev\w*)?|is tanimi|pozisyon(?:un)? (?:tanimi|hakkinda|ozeti|sorumluluklari)|neler yapacaksiniz|ne yapacaksin\w*|isin tanimi|responsibilit(?:y|ies)|duties(?: and responsibilities)?|job (?:duties|summary|responsibilities)|role (?:overview|description|summary|and responsibilities)|position (?:summary|overview|description)|what (?:youll|you will) (?:do|achieve|own|work on|be doing|accomplish|build|deliver|drive|focus on)|what you do|in this role|about the (?:role|job|position|opportunity)|role|impact|day to day|a day in the life|the opportunity|how youll (?:contribute|make an impact)|the (?:impact|difference) you (?:will|ll) (?:have|make)|a typical day|sizi neler bekliyor.*)$`)],
  ["requirements", new RegExp(String.raw`^(?:(?:aranan|gerekli|temel|zorunlu|genel|adayda aranan)\s)?(?:nitelik\w*(?: ve (?:ozellik\w*|deneyim\w*|beceri\w*))?|ozellik\w*|yetkinlik\w*|gereksinim\w*|beklenti\w*|aday profili|adaydan beklentilerimiz|kimleri ariyoruz|aradigimiz \w+(?: \w+)?|adayda olmasi gerekenler|olmazsa olmazlar|requirements?|qualifications?|(?:minimum|basic|required|essential|mandatory|key|core) (?:qualifications|requirements|skills|experience)|(?:skills|experience|qualifications|requirements)(?: (?:and|&) (?:experience|skills|qualifications|requirements))?|(?:what|skills) (?:youll|you will|you) (?:need|bring|have)(?: to (?:bring|succeed|have))?|what youll need|what were looking for|who were looking for|who we are looking for|who you are|about you|you have|you bring|youll bring|you might have|you should have|youll have|must haves?|must have skills?|(?:the )?ideal candidate|candidate profile|your (?:profile|background|experience|skills)|what makes you a good fit|looking for|what we look for|your expertise|expertise|(?:examples of )?(?:desirable|essential) skills.*|why you should(?: and shouldnt)? apply|bekledigimiz nitelikler(?: neler olacak)?|aday kriterleri|is gereklilikleri)$`)],
  ["about", new RegExp(String.raw`^(?:about (?:us|the (?:team|company|organization|org|business)|our (?:company|team))|about [a-z0-9]+(?: [a-z0-9]+)?|who we are|who are we|biz kimiz|hakkimizda|(?:sirket|firma)(?:imiz)? hakkinda|(?:sirket|firma) profili|kurumsal|company (?:overview|profile|description|background)|our (?:company|mission|story|team|culture|values|vision)|the team|team overview|why (?:join )?[a-z0-9]+(?: [a-z0-9]+)?|introduction|what we do|the company|the community you (?:will|ll) join|what makes [a-z0-9]+ special)$`)],
  ["other", new RegExp(String.raw`^(?:job description|is aciklamasi|ilan aciklamasi|aciklama|how to apply|application process|(?:our )?(?:hiring|interview) process|next steps|basvuru (?:sureci|nasil)\w*|locations?|available locations|your location|lokasyon|calisma (?:sekli|saatleri)(?: ve (?:sekli|saatleri))?)$`)],
];

/** Başlık metnini normlar: aksansız küçük harf, kesme işareti atılır, noktalama boşluk, sözcük sayısı sınırlı. */
const headKey = (s: string): string => norm(s).replace(/['’`´]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/** Normlanmış bir başlık metninin bilinen bölümü; bilinmiyorsa null. */
export function headingSection(head: string): AdSection | null {
  const k = headKey(head);
  if (!k || k.split(" ").length > 9) return null;
  for (const [sec, re] of HEADINGS) if (re.test(k)) return sec;
  return null;
}

const BULLET = /^\s*(?:[-•*·–▪◦●]|\d{1,2}[.)])\s+/;
const UPPER_HEAD = /^[^a-zçğıöşü]*[A-ZÇĞİÖŞÜ]{2,}[^a-zçğıöşü]*$/; // tümü büyük harf (rakam/noktalama serbest)

/** Satır başlık mı? { section, rest } (rest: "Başlık: devam" biçiminde satır içi metin) ya da null. */
function headingOf(raw: string, upperOk: boolean): { section: AdSection; heading: string; rest: string } | null {
  const bullet = BULLET.test(raw);
  const line = raw.replace(BULLET, "").replace(/^[\s#>]+/, "").replace(/\*\*|__/g, "").trim();
  if (!line) return null;
  // "Başlık: devam" (ilk 60 karakterde iki nokta, başlık bilinen bir başlık).
  const colon = line.indexOf(":");
  if (colon > 0 && colon <= 60) {
    const sec = headingSection(line.slice(0, colon));
    if (sec) return { section: sec, heading: line.slice(0, colon).trim(), rest: line.slice(colon + 1).trim() };
  }
  const bare = line.replace(/[:;\-–—\s]+$/, "").trim();
  const words = bare.split(/\s+/).length;
  // Madde işaretli satır yalnız iki nokta ile bitiyorsa başlık sayılır; düz cümle/madde ("Gerekli olduğunda mesai yapmak,") sayılmaz.
  if (bullet && !/:\s*$/.test(line)) return null;
  if (/[,;.]$/.test(bare) || words > 9) return null;
  // "Aranan Nitelikler - İş Gereklilikleri": çizgiden önceki kısım da denenir.
  const sec = headingSection(bare) ?? headingSection(bare.split(/\s+[-–—]\s+/)[0]);
  if (sec) return { section: sec, heading: bare, rest: "" };
  // Tanınmayan başlık: TÜMÜ BÜYÜK HARF (≥2 sözcük) ya da iki nokta ile biten kısa Başlık Biçimi: önceki bölümü bitirir, kendisi "other".
  if (upperOk && !bullet && words >= 2 && words <= 8 && UPPER_HEAD.test(bare) && !/https?:/.test(bare)) return { section: "other", heading: bare, rest: "" };
  if (!bullet && /:\s*$/.test(line) && words <= 4 && bare.split(/\s+/).every((w) => /^[A-ZÇĞİÖŞÜ0-9]/.test(w))) return { section: "other", heading: bare, rest: "" };
  return null;
}

/**
 * İlanı bölümlere ayırır. İlk başlıktan önceki giriş "about" (hiç başlık yoksa tümü "body").
 * Aynı bölüm art arda gelirse birleşir. Boş satırlar atılır; madde işaretleri korunur (cümle ayırıcı temizler).
 */
export function segmentAd(text: string): AdBlock[] {
  const blocks: AdBlock[] = [];
  let cur: AdBlock | null = null;
  let pre: string[] = []; // ilk başlıktan önceki satırlar
  let seenHeading = false;
  const intro = (lines: string[]): AdBlock[] => {
    // shortcut: başlıksız giriş + sonra başlık geliyorsa, madde işaretli ya da virgülle biten satırlar (kariyer.net'te nitelik listesi başlıksız gelir) nitelik, düz cümleler hakkında sayılır.
    const out: AdBlock[] = [];
    let open = false; // önceki satır virgülle biten liste maddesi
    for (const l of lines) {
      const item: boolean = /^[-•*·–▪◦●]/.test(l) || /,$/.test(l) || (open && l.length <= 120);
      open = item && /,$/.test(l);
      const sec: AdSection = item ? "requirements" : "about";
      if (out.at(-1)?.section !== sec) out.push({ section: sec, heading: null, lines: [] });
      out.at(-1)!.lines.push(l);
    }
    return out;
  };
  const push = (sec: AdSection, heading: string | null, line?: string) => {
    if (!cur || cur.section !== sec || heading) {
      cur = { section: sec, heading, lines: [] };
      blocks.push(cur);
    }
    if (line) cur.lines.push(line);
  };
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  // Metnin çoğu büyük harfliyse (hepsi büyük yazılmış ilan) büyük harf başlık ipucu işe yaramaz.
  const upperOk = lines.filter((l) => UPPER_HEAD.test(l.trim())).length * 2 < lines.length;
  for (const raw of lines) {
    const h = headingOf(raw, upperOk);
    if (h) {
      if (!seenHeading && pre.length) {
        blocks.push(...intro(pre));
        pre = [];
      }
      seenHeading = true;
      push(h.section, h.heading, h.rest || undefined);
    } else if (!seenHeading) pre.push(raw.trim());
    else push(cur!.section, null, raw.trim());
  }
  if (!seenHeading && pre.length) blocks.push({ section: "body", heading: null, lines: pre });
  return blocks;
}

// Cümle düzeyi: bölüm ne olursa olsun yasal/uyum ve yan hak cümleleri beceri sayılmaz.
const LEGAL_SENTENCE = /(equal opportunity|equal employment|eeo\b|reasonable accommodation|without regard to|discriminat\w*|protected (?:class|characteristic|veteran)|veteran status|disability status|kisisel verilerin|kvkk|aydinlatma|gizlilik (?:politika|kural|sozlesme|ilke)\w*|privacy (?:policy|notice|statement)|background (?:check|screening)|uygun hareket et\w*|uyum(?:lu)? (?:sagla|ol)\w*|riayet et\w*|(?:compl(?:y|iance)|adhere|abide)\b.{0,10}\b(?:with|to|by)\b|in accordance with)/;
const BENEFIT_SENTENCE = /(\$\s?\d|€\s?\d|₺\s?\d|\b\d[\d.,]*\s?(?:usd|eur|tl)\b|salary range|pay range|hourly range|annual (?:base )?salary|competitive (?:cash )?compensation|compensation (?:range|package)|health insurance|dental|401\(?k|paid (?:time off|leave|vacation)|stock options|yan hak|ozel saglik sigorta\w*|yemek (?:karti|hizmeti)|servis imkan\w*)/;

// Firma tanıtımı cümlesi ("notable customers like Notion, Shopify"): anılan adlar adaydan istenen teknoloji değildir.
const ABOUT_SENTENCE = /((?:customers|clients|partners)\s+(?:like|such as|include|including)|trusted by|musterilerimiz arasinda|referanslarimiz)/;

/** Cümlenin bölümü: yasal/uyum, yan hak ve firma tanıtımı cümleleri bulunduğu bölümden bağımsız o türe düşer. */
export function sentenceSection(sentence: string, section: AdSection): AdSection {
  if (section === "legal" || section === "benefits") return section;
  const n = norm(sentence);
  if (LEGAL_SENTENCE.test(n)) return "legal";
  if (BENEFIT_SENTENCE.test(n)) return "benefits";
  if (ABOUT_SENTENCE.test(n)) return "about";
  return section;
}
