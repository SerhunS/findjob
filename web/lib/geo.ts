// Konum metni -> yapılandırılmış yerler (il/şehir + ülke kodu), çalışma şekli, "Türkiye geneli"; uzaktan ilanlar için Türkiye uygunluğu.
// Veri lib/places.ts'ten gelir (81 il + dünya şehirleri). Harici API yok.
// shortcut: kapsam dışı şehir adı ülke belirtilmişse yalnız ülke koduna düşer; ülke de bilinmiyorsa yer atlanır. Türkçe ülke adları ve İstanbul/İzmir/Ankara ilçeleri yalnız yaygın olanlarla sınırlı.
import { fold, PLACES, type Place } from "./places";

export type GeoPlace = { city?: string; countryCode: string };
export type WorkMode = "remote" | "hybrid" | "onsite";
export type Parsed = { places: GeoPlace[]; remote: WorkMode | null; allTurkey: boolean };
export type TrEligible = "yes" | "no" | "unknown";

const key = (s: string) => fold(s).replace(/\./g, "").replace(/[-_]/g, " ").replace(/\s+/g, " ").trim();

const CITY = new Map<string, Place>();
const COUNTRY = new Map<string, string>();
const CODES = new Set<string>();
const BY_CITY_CODE = new Map<string, string>(); // "DE|berlin" -> "DE-berlin"
for (const p of PLACES) {
  CODES.add(p.countryCode);
  if (p.city) {
    CITY.set(key(p.city), p);
    BY_CITY_CODE.set(`${p.countryCode}|${key(p.city)}`, p.code);
  } else COUNTRY.set(key(p.country), p.countryCode);
}

const alias = (to: string, ...names: string[]) => names.forEach((n) => COUNTRY.set(key(n), to));
alias("TR", "Turkey", "Türkiye", "Turkiye", "Republic of Turkey", "Türkiye Cumhuriyeti", "KKTC");
alias("US", "USA", "US", "U.S.", "U.S.A.", "United States of America", "America", "ABD", "Amerika");
alias("GB", "UK", "U.K.", "Great Britain", "Britain", "England", "Scotland", "Wales", "Northern Ireland", "İngiltere", "Birleşik Krallık");
alias("DE", "Deutschland", "Almanya");
alias("NL", "Holland", "The Netherlands", "Hollanda");
alias("FR", "Fransa");
alias("ES", "Spain", "España", "İspanya");
alias("IT", "Italia", "İtalya");
alias("CH", "İsviçre");
alias("AT", "Österreich", "Avusturya");
alias("BE", "Belçika");
alias("SE", "İsveç");
alias("DK", "Danimarka");
alias("NO", "Norveç");
alias("FI", "Finlandiya");
alias("PL", "Polonya");
alias("CZ", "Czech Republic", "Çekya");
alias("HU", "Macaristan");
alias("RO", "Romanya");
alias("BG", "Bulgaristan");
alias("GR", "Yunanistan");
alias("UA", "Ukrayna");
alias("CY", "Kıbrıs");
alias("CA", "Kanada");
alias("MX", "Meksika");
alias("BR", "Brezilya");
alias("AE", "UAE", "Birleşik Arap Emirlikleri");
alias("IL", "İsrail");
alias("EG", "Mısır");
alias("IN", "Hindistan");
alias("JP", "Japonya");
alias("KR", "Korea", "Güney Kore");
alias("CN", "Çin", "PRC");
alias("AU", "Avustralya");
alias("NZ", "Yeni Zelanda");
alias("AZ", "Azerbaycan");
alias("GE", "Gürcistan");
alias("IE", "Republic of Ireland", "İrlanda");
alias("PT", "Portekiz");
alias("SA", "KSA");

const city = (to: string, ...names: string[]) => {
  const p = CITY.get(key(to));
  if (p) names.forEach((n) => CITY.set(key(n), p));
};
city("New York", "NYC", "New York City", "Manhattan", "Brooklyn");
city("San Francisco", "SF", "San Francisco Bay", "San Francisco Bay Area", "Bay Area", "Silicon Valley", "South San Francisco");
city("Washington", "Washington DC", "Washington D.C.", "DC", "D.C.");
city("Munich", "München", "Munchen", "Münih");
city("Cologne", "Köln", "Koln");
city("Vienna", "Wien", "Viyana");
city("Prague", "Praha", "Prag");
city("Lisbon", "Lisboa", "Lizbon");
city("Rome", "Roma");
city("Milan", "Milano");
city("Turin", "Torino");
city("London", "Londra", "Greater London");
city("Geneva", "Genève", "Geneve", "Cenevre");
city("Zurich", "Zürich", "Zürih");
city("Brussels", "Bruxelles", "Brussel", "Brüksel");
city("Antwerp", "Antwerpen");
city("The Hague", "Den Haag");
city("Warsaw", "Warszawa", "Varşova");
city("Bucharest", "București", "Bükreş");
city("Athens", "Athína", "Atina");
city("Kyiv", "Kiev");
city("Gothenburg", "Göteborg");
city("Copenhagen", "København", "Kopenhag");
city("Mexico City", "Ciudad de México", "CDMX");
city("Bangalore", "Bengaluru");
city("Delhi", "New Delhi");
city("Tel Aviv", "Tel Aviv-Yafo", "Tel Aviv Yafo");
city("Ho Chi Minh City", "Saigon", "HCMC");
city("Paris", "Pariz");
city("Frankfurt", "Frankfurt am Main");
city("Cluj-Napoca", "Cluj");
city("Moscow", "Moskova");

// İstanbul/Ankara/İzmir/Bursa/Kocaeli ilçe ve semtleri -> il.
const DISTRICTS: Record<string, string> = {};
for (const [prov, list] of Object.entries({
  İstanbul: "Kadıköy,Beşiktaş,Şişli,Maslak,Levent,Ataşehir,Ümraniye,Üsküdar,Kartal,Pendik,Maltepe,Bakırköy,Sarıyer,Beylikdüzü,Esenyurt,Başakşehir,Sancaktepe,Tuzla,Beyoğlu,Fatih,Zeytinburnu,Kağıthane,Esenler,Bağcılar,Avcılar,Küçükçekmece,Sultanbeyli,Çekmeköy,Gaziosmanpaşa,Eyüpsultan,Silivri,Çatalca",
  Ankara: "Çankaya,Kızılay,Keçiören,Yenimahalle,Etimesgut,Sincan,Mamak,Gölbaşı,Altındağ,Ostim,Bilkent",
  İzmir: "Bornova,Karşıyaka,Konak,Bayraklı,Çiğli,Buca,Gaziemir,Balçova,Narlıdere,Urla,Çeşme,Torbalı",
  Bursa: "Nilüfer,Osmangazi,Yıldırım,Mudanya,Gemlik",
  Kocaeli: "Gebze,İzmit,Gölcük,Darıca,Körfez,Başiskele,Derince",
  Sakarya: "Adapazarı,Serdivan,Sapanca",
  Antalya: "Konyaaltı,Muratpaşa,Alanya,Manavgat,Kemer",
  Tekirdağ: "Çorlu,Çerkezköy,Süleymanpaşa",
  Manisa: "Akhisar,Turgutlu,Salihli,Yunusemre,Şehzadeler",
  Gaziantep: "Şahinbey,Şehitkamil",
  Hatay: "İskenderun,Antakya",
})) for (const d of list.split(",")) DISTRICTS[key(d)] = prov;

const STATE_ABBR = new Set("AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC".split(" "));
const STATE_NAMES = new Set(
  "alabama,alaska,arizona,arkansas,california,colorado,connecticut,delaware,florida,georgia,hawaii,idaho,illinois,indiana,iowa,kansas,kentucky,louisiana,maine,maryland,massachusetts,michigan,minnesota,mississippi,missouri,montana,nebraska,nevada,new hampshire,new jersey,new mexico,new york,north carolina,north dakota,ohio,oklahoma,oregon,pennsylvania,rhode island,south carolina,south dakota,tennessee,texas,utah,vermont,virginia,washington,west virginia,wisconsin,wyoming".split(","),
);
const CA_PROVINCES = new Set("ontario,quebec,british columbia,alberta,manitoba,nova scotia,saskatchewan".split(","));

const NOISE =
  /\b(fully|remote|remotely|hybrid|on ?site|uzaktan|hibrit|home ?office|office|offices|hq|headquarters|area|metropolitan|metro|greater|based|only|region|province|ili|il|merkez|merkezi|ofis|ofisi)\b/g;
const LEAD = /^(in|within|across|from|located in|based in|anywhere in|any|all of|all)\s+(the\s+)?/;

const isRemote = /\b(remote|remotely|uzaktan|home ?office|work from home|wfh|telecommut\w*|anywhere|worldwide|distributed)\b/;
const isHybrid = /\b(hybrid|hibrit|hybride)\b/;
const isOnsite = /\b(on ?site|onsite|ofiste|ofisten|yerinde|in ?office)\b/;
const TURKEY_WIDE = /turkiye geneli|turkiye genelinde|tum turkiye|turkey ?wide|all (of )?turkey|tum iller/;
const MORE = /\+\s*(\d+)\s*(il|sehir|more|cities|locations?)\b/;

/** Konum metnini ayrıştırır. `source` kaynak adıdır ("kariyer.net", "remotive", "greenhouse:acme"). */
export function parseLocation(raw: string | null | undefined, source = ""): Parsed {
  const src = source.split(":")[0].toLowerCase();
  const text = (raw ?? "").trim();
  const f = key(text);
  const out: GeoPlace[] = [];
  let allTurkey = false;
  if (text) {
    // "Remote-US" / "US-Remote" biçimlerini ayır; "+80 il daha" ve "(Tümü)" gibi kalıpları ayrı işle.
    const spaced = text.replace(/\b(remote|hybrid|uzaktan|hibrit)\s*-\s*/gi, "$1 / ").replace(/\s*-\s*(remote|hybrid|uzaktan|hibrit)\b/gi, " / $1");
    const more = MORE.exec(fold(spaced));
    if (more && Number(more[1]) >= 20) allTurkey = true; // shortcut: kariyer.net "İstanbul (Tümü) +80 il daha" tüm illeri sayar; küçük sayılarda hangi illerin olduğu bilinmez
    if (TURKEY_WIDE.test(f)) allTurkey = true;
    const tokens = spaced.split(/[,;|/•·–—\n()[\]+:&]| - | or | and | ve | veya /i);
    for (const rawTok of tokens) {
      const tok = rawTok.trim();
      const t = key(tok).replace(NOISE, " ").replace(/\s+/g, " ").trim().replace(LEAD, "").trim();
      if (!t) continue;
      const abbr = /^[A-Z]{2}$/.test(tok) ? tok : "";
      const prev = out[out.length - 1];
      const stateLike = (abbr && STATE_ABBR.has(abbr)) || STATE_NAMES.has(t);
      if (stateLike || CA_PROVINCES.has(t)) {
        const ca = CA_PROVINCES.has(t);
        const own = abbr && CODES.has(abbr) ? abbr : COUNTRY.get(t);
        if (!ca && prev?.countryCode === "US") continue; // "Seattle, WA" / "Atlanta, Georgia"
        if (prev && (own === prev.countryCode || (ca && prev.countryCode === "CA"))) continue; // "Berlin, DE" / "Tbilisi, Georgia"
        if (prev) {
          out[out.length - 1] = { countryCode: ca ? "CA" : "US" }; // "Paris, TX" / "Cambridge, MA"
          continue;
        }
        if (!own && !CITY.has(t)) {
          out.push({ countryCode: ca ? "CA" : "US" });
          continue;
        }
      }
      const dist = DISTRICTS[t];
      const p = CITY.get(dist ? key(dist) : t);
      if (p?.city && (!dist || p.countryCode === "TR")) {
        out.push({ city: p.city, countryCode: p.countryCode });
        continue;
      }
      const cc = COUNTRY.get(t) ?? (abbr && CODES.has(abbr) ? abbr : undefined);
      if (!cc) continue;
      if (prev?.city && prev.countryCode !== cc) out.pop(); // açık ülke adı, ondan önceki farklı ülkedeki şehir eşleşmesinden güvenilir
      out.push({ countryCode: cc });
    }
  }
  // Tekilleştir; şehri olan ülkenin yalın ülke girişi düşer.
  const seen = new Set<string>();
  const places = out.filter((p) => {
    const k = `${p.countryCode}|${p.city ?? ""}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).filter((p) => p.city || !out.some((q) => q.city && q.countryCode === p.countryCode));
  // Yalnız "Türkiye": il belirtilmemiş, yani ülke geneli.
  if (places.some((p) => !p.city && p.countryCode === "TR")) allTurkey = true;
  const remote: WorkMode | null = isHybrid.test(f) ? "hybrid" : isRemote.test(f) || src === "remotive" ? "remote" : isOnsite.test(f) ? "onsite" : null;
  // shortcut: kariyer.net ilanları Türkiye kabul edilir (yurt dışı oranı küçük); "yurt dışı" yazıyorsa dokunulmaz.
  if (src === "kariyer.net" && !places.length && text && !/yurt ?disi/.test(f)) places.push({ countryCode: "TR" });
  return { places, remote, allTurkey };
}

/** Yerin süzgeç kodu: il "TR-35", dünya şehri "DE-berlin", yalnız ülke "DE". Veri setinde olmayan şehir ülke koduna düşer. */
export const geoCode = (p: GeoPlace) => (p.city ? (BY_CITY_CODE.get(`${p.countryCode}|${key(p.city)}`) ?? p.countryCode) : p.countryCode);

// --- Uzaktan ilan: Türkiye'den başvurulabilir mi? ---------------------------------------------------------------
const WHERE = "us|usa|u s|u s a|united states|eu|e u|european union|eea|uk|u k|united kingdom|great britain|canada|australia|germany|france|netherlands|spain|ireland|poland|portugal|italy|sweden|brazil|india|mexico|north america|latam|latin america";
const TZ = "pst|pdt|pt|pacific|est|edt|et|eastern|cst|cdt|central|mst|mdt|mountain|us";
const NO: RegExp[] = [
  new RegExp(`\\b(${WHERE})\\s+(only|residents? only|citizens? only|based only|candidates only|applicants only)\\b`),
  new RegExp(`\\bonly\\s+(open\\s+to\\s+|considering\\s+)?(candidates\\s+|applicants\\s+)?(from|in|within|residing in|located in|based in)\\s+(the\\s+)?(${WHERE})\\b`),
  new RegExp(`\\bmust\\s+(be\\s+|currently\\s+be\\s+)?(located|based|resident|residing|living|reside|live|work)\\s+(in|within|from)\\s+(the\\s+)?(${WHERE})\\b`),
  new RegExp(`\\b(authori[sz]ed|eligible|legally\\s+entitled|permitted|legally\\s+able)\\s+to\\s+work\\s+(in|within)\\s+(the\\s+)?(${WHERE})\\b`),
  new RegExp(`\\bwork\\s+(authori[sz]ation|permit|visa)\\s+(in|for|to work in)\\s+(the\\s+)?(${WHERE})\\b`),
  new RegExp(`\\b(${WHERE})\\s+work\\s+(authori[sz]ation|permit|visa)\\b`),
  /\bright to work in (the )?(uk|u k|united kingdom|eu|europe|us|usa)\b/,
  /\b(uk|u k|us|usa|eu)\s+right to work\b/,
  /\b(us|usa|u s|united states)\s+(citizens?|citizenship|residents?)\b/,
  /\bsecurity clearance\b/,
  new RegExp(`\\bremote\\s*[(\\-/,:–]*\\s*(in\\s+)?(the\\s+)?(${WHERE})\\s*\\)?(\\s|$|[.,;])`),
  new RegExp(`(^|[\\s(,/-])(${WHERE})\\s*[-–/(]?\\s*remote\\b`),
  new RegExp(`\\banywhere\\s+in\\s+(the\\s+)?(${WHERE})\\b`),
  new RegExp(`\\b(${TZ})\\s+(time ?zones?|hours|business hours|working hours)\\s+(only|required)\\b`),
  new RegExp(`\\b(only|must (work|be available|overlap)[a-z ]{0,20}?)\\s+(in |during |with )?(the )?(${TZ})\\s+(time ?zones?|hours)\\b`),
  new RegExp(`\\b(${TZ})\\s+(hours|time ?zones?)\\s+(overlap|alignment)\\b`),
  /\bmust (work|be available)[a-z ,]{0,30}\b(pst|est|cst|mst|pacific|eastern|central)\b/,
  /\b(utc|gmt)\s?-\s?(5|6|7|8)\b[^.\n]{0,40}\b(only|required|must|overlap)\b/,
];
const YES: RegExp[] = [
  /\b(turkey|turkiye|istanbul)\b/, // "Türkiye'den", "Remote - Turkey"
  /\bemea\b/,
  /\bworld ?wide\b/,
  /\bwork from anywhere\b|\banywhere in the world\b|\bglobal(ly)? remote\b|\bremote global(ly)?\b|\bfully distributed\b|\blocation independent\b|\bany(where| country| location)\b(?! in)/,
  /\bcandidates (from )?(all over|around) the world\b/,
];

/** Uzaktan ilan metninden (konum + unvan + açıklama) Türkiye'den başvurulabilirlik. Önce kısıtlar, sonra açık izinler. */
export function remoteEligibility(text: string | null | undefined): TrEligible {
  const f = key(text ?? "");
  if (!f) return "unknown";
  if (NO.some((r) => r.test(f))) return "no";
  if (YES.some((r) => r.test(f))) return "yes";
  return "unknown";
}

/** Uzaktan ilan için nihai uygunluk: metin kararsızsa ve konum yalnız başka ülke(ler)i adlandırıyorsa "no", Türkiye'yi adlandırıyorsa "yes". Uzaktan değilse null. */
export function trEligibility(mode: WorkMode | null, g: Parsed, text: string): TrEligible | null {
  if (mode !== "remote") return null;
  const r = remoteEligibility(text);
  if (r !== "unknown") return r;
  if (g.allTurkey || g.places.some((p) => p.countryCode === "TR")) return "yes";
  // shortcut: "Remote - Berlin" ya da Remotive "USA" gibi tek ülkeye bağlı konum başvuru kısıtı sayılır; EOR ile her yerden işe alan firmalar yanlış "no" alabilir.
  return g.places.length ? "no" : "unknown";
}

export type JobGeo = { places: string[]; countryCodes: string[]; workMode: WorkMode | null; allTurkey: boolean; trEligible: TrEligible | null };

/** İlan satırının konum sütunları. `country` ayrı ülke alanı (Lever/Ashby), yalnız konum metni yer vermediyse kullanılır. */
export function jobGeo(j: { location?: string | null; country?: string | null; source: string; remote?: boolean | null; title?: string; description?: string | null }): JobGeo {
  const g = parseLocation(j.location, j.source);
  if (!g.places.length && j.country) g.places = parseLocation(j.country, j.source).places;
  const workMode = g.remote ?? (j.remote === true ? "remote" : null);
  const codes = g.places.map(geoCode);
  return {
    places: [...new Set(codes)],
    countryCodes: [...new Set([...g.places.map((p) => p.countryCode), ...(g.allTurkey ? ["TR"] : [])])],
    workMode,
    allTurkey: g.allTurkey,
    trEligible: trEligibility(workMode, g, `${j.location ?? ""}\n${j.title ?? ""}\n${(j.description ?? "").slice(0, 20000)}`),
  };
}
