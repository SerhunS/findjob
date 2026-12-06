// Konum önerileri: statik veri seti, harici API yok.
// shortcut: Türkçe ülke adları (Almanya…) ve ilçeler yok; yalnızca İngilizce ülke/şehir adlarıyla aranır.

// code: süzgeç/veritabanı kodu. İl: "TR-35" (plaka), dünya şehri: "DE-berlin", yalnız ülke: "DE".
export type Place = { label: string; city?: string; country: string; countryCode: string; code: string };

const PROVINCES =
  "Adana,Adıyaman,Afyonkarahisar,Ağrı,Aksaray,Amasya,Ankara,Antalya,Ardahan,Artvin,Aydın,Balıkesir,Bartın,Batman,Bayburt,Bilecik,Bingöl,Bitlis,Bolu,Burdur,Bursa,Çanakkale,Çankırı,Çorum,Denizli,Diyarbakır,Düzce,Edirne,Elazığ,Erzincan,Erzurum,Eskişehir,Gaziantep,Giresun,Gümüşhane,Hakkâri,Hatay,Iğdır,Isparta,İstanbul,İzmir,Kahramanmaraş,Karabük,Karaman,Kars,Kastamonu,Kayseri,Kilis,Kırıkkale,Kırklareli,Kırşehir,Kocaeli,Konya,Kütahya,Malatya,Manisa,Mardin,Mersin,Muğla,Muş,Nevşehir,Niğde,Ordu,Osmaniye,Rize,Sakarya,Samsun,Şanlıurfa,Siirt,Sinop,Sivas,Şırnak,Tekirdağ,Tokat,Trabzon,Tunceli,Uşak,Van,Yalova,Yozgat,Zonguldak".split(",");

// Plaka sırası (1..81): kod "TR-<plaka>".
const PLATES = "Adana,Adıyaman,Afyonkarahisar,Ağrı,Amasya,Ankara,Antalya,Artvin,Aydın,Balıkesir,Bilecik,Bingöl,Bitlis,Bolu,Burdur,Bursa,Çanakkale,Çankırı,Çorum,Denizli,Diyarbakır,Edirne,Elazığ,Erzincan,Erzurum,Eskişehir,Gaziantep,Giresun,Gümüşhane,Hakkâri,Hatay,Isparta,Mersin,İstanbul,İzmir,Kars,Kastamonu,Kayseri,Kırklareli,Kırşehir,Kocaeli,Konya,Kütahya,Malatya,Manisa,Kahramanmaraş,Mardin,Muğla,Muş,Nevşehir,Niğde,Ordu,Rize,Sakarya,Samsun,Siirt,Sinop,Sivas,Tekirdağ,Tokat,Trabzon,Tunceli,Şanlıurfa,Uşak,Van,Yozgat,Zonguldak,Aksaray,Bayburt,Karaman,Kırıkkale,Batman,Şırnak,Bartın,Ardahan,Iğdır,Yalova,Karabük,Kilis,Osmaniye,Düzce".split(",");

// "Ülke|KOD: şehir, şehir…"
const WORLD = `Germany|DE: Berlin, Munich, Hamburg, Frankfurt, Cologne, Stuttgart, Düsseldorf, Leipzig
Netherlands|NL: Amsterdam, Rotterdam, The Hague, Utrecht, Eindhoven
United Kingdom|GB: London, Manchester, Edinburgh, Cambridge, Bristol, Birmingham, Glasgow, Leeds
Ireland|IE: Dublin, Cork
France|FR: Paris, Lyon, Toulouse, Nice
Spain|ES: Madrid, Barcelona, Valencia, Málaga
Portugal|PT: Lisbon, Porto
Italy|IT: Milan, Rome, Turin
Switzerland|CH: Zurich, Geneva, Lausanne
Austria|AT: Vienna
Belgium|BE: Brussels, Antwerp
Luxembourg|LU: Luxembourg
Sweden|SE: Stockholm, Gothenburg, Malmö
Denmark|DK: Copenhagen, Aarhus
Norway|NO: Oslo
Finland|FI: Helsinki
Poland|PL: Warsaw, Kraków, Wrocław, Gdańsk
Czechia|CZ: Prague, Brno
Hungary|HU: Budapest
Romania|RO: Bucharest, Cluj-Napoca
Bulgaria|BG: Sofia
Greece|GR: Athens, Thessaloniki
Estonia|EE: Tallinn
Lithuania|LT: Vilnius
Latvia|LV: Riga
Croatia|HR: Zagreb
Serbia|RS: Belgrade
Ukraine|UA: Kyiv
Cyprus|CY: Nicosia
United States|US: New York, San Francisco, Seattle, Austin, Boston, Los Angeles, Chicago, Denver, Atlanta, Washington, San Diego, Miami, Dallas, Palo Alto, San Jose, Portland, Raleigh, Pittsburgh
Canada|CA: Toronto, Vancouver, Montreal, Ottawa, Calgary, Waterloo
Mexico|MX: Mexico City, Guadalajara
Brazil|BR: São Paulo, Rio de Janeiro
Argentina|AR: Buenos Aires
Chile|CL: Santiago
Colombia|CO: Bogotá
United Arab Emirates|AE: Dubai, Abu Dhabi
Saudi Arabia|SA: Riyadh, Jeddah
Qatar|QA: Doha
Kuwait|KW: Kuwait City
Bahrain|BH: Manama
Oman|OM: Muscat
Israel|IL: Tel Aviv, Jerusalem
Egypt|EG: Cairo
Morocco|MA: Casablanca
Nigeria|NG: Lagos
Kenya|KE: Nairobi
South Africa|ZA: Cape Town, Johannesburg
Singapore|SG: Singapore
India|IN: Bangalore, Hyderabad, Mumbai, Delhi, Pune, Chennai
Japan|JP: Tokyo, Osaka
South Korea|KR: Seoul
China|CN: Shanghai, Beijing, Shenzhen
Hong Kong|HK: Hong Kong
Taiwan|TW: Taipei
Vietnam|VN: Ho Chi Minh City, Hanoi
Thailand|TH: Bangkok
Malaysia|MY: Kuala Lumpur
Indonesia|ID: Jakarta
Philippines|PH: Manila
Pakistan|PK: Karachi, Lahore
Australia|AU: Sydney, Melbourne, Brisbane, Perth
New Zealand|NZ: Auckland, Wellington
Azerbaijan|AZ: Baku
Georgia|GE: Tbilisi
Kazakhstan|KZ: Almaty`;

const TR: Place[] = PROVINCES.map((city) => ({ label: `${city}, Turkey`, city, country: "Turkey", countryCode: "TR", code: `TR-${PLATES.indexOf(city) + 1}` }));
// Türkiye girişi: "Turkey" ve "Türkiye" yazınca bu çıkar; eski kayıtlı "Turkey" etiketi labelCode ile yine TR'ye çözülür.
export const TURKIYE_ALL = "Türkiye (tümü)";
const COUNTRIES: Place[] = [{ label: TURKIYE_ALL, country: "Turkey", countryCode: "TR", code: "TR" }];
const slug = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const CITIES: Place[] = [];
for (const line of WORLD.split("\n")) {
  const [head, rest] = line.split(": ");
  const [country, countryCode] = head.split("|");
  COUNTRIES.push({ label: country, country, countryCode, code: countryCode });
  for (const city of rest.split(", ")) CITIES.push({ label: `${city}, ${country}`, city, country, countryCode, code: `${countryCode}-${slug(city)}` });
}
// Sıra, eşit puanda öncelik sırasıdır: Türkiye illeri, ülkeler, dünya şehirleri.
// "Türkiye (tümü)" en başta: "tur"/"turkey" yazınca ilk o gelir.
export const PLACES: readonly Place[] = [COUNTRIES[0], ...TR, ...COUNTRIES.slice(1), ...CITIES];

/** Aksan ve Türkçe harf farklarını siler: "İzmir", "izmir", "IZMIR" -> "izmir". */
export const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/ı/g, "i").toLowerCase();

// Türkiye girişi İngilizce yazımla da bulunur ("turkey").
const INDEX = PLACES.map((p, i) => ({ p, i, k: fold(p.code === "TR" ? `${p.label} Turkey` : p.label) }));

/** Önce baştan eşleşme, sonra kelime başı, sonra içerme; eşitlikte Türkiye, sonra veri sırası. */
export function searchPlaces(q: string, limit = 8): Place[] {
  const n = fold(q).trim().replace(/\s+/g, " ");
  if (!n) return [];
  const scored: { p: Place; s: number; i: number }[] = [];
  for (const { p, i, k } of INDEX) {
    const at = k.indexOf(n);
    if (at < 0) continue;
    const s = at === 0 ? 0 : /[\s,\-]/.test(k[at - 1]) ? 1 : 2;
    scored.push({ p, s: s * 2 + (p.countryCode === "TR" ? 0 : 1), i });
  }
  return scored.sort((a, b) => a.s - b.s || a.i - b.i).slice(0, limit).map((x) => x.p);
}

/** Etiketin şehir (yoksa ülke) kısmı: "Manisa, Turkey" -> "Manisa". İlan konumu eşleştirmesi için. */
export const placeCity = (label: string) => label.split(",")[0].trim();

const BY_CODE = new Map(PLACES.map((p) => [p.code, p]));
const BY_LABEL = new Map(PLACES.map((p) => [fold(p.label), p]));
for (const p of PLACES) if (p.city && !BY_LABEL.has(fold(p.city))) BY_LABEL.set(fold(p.city), p); // "İzmir" yazılmış eski kayıtlar
BY_LABEL.set("turkey", BY_CODE.get("TR")!);
BY_LABEL.set("turkiye", BY_CODE.get("TR")!);

export const placeByCode = (code: string) => BY_CODE.get(code);
/** Kayıtlı profil konumu etiketi -> kod ("Manisa, Turkey" -> "TR-45"; "Turkey" / "Türkiye (tümü)" -> "TR"). Bilinmeyen etiket undefined. */
export const labelCode = (label: string) => BY_LABEL.get(fold(label).trim())?.code;
/** Kodun görünen adı; bilinmeyen kod undefined. */
export const codeLabel = (code: string) => BY_CODE.get(code)?.label;
