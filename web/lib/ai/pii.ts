// Kişisel veri gizleme: e-posta, telefon, TC kimlik no ve kişisel profil adresleri yapay zekâya gitmeden yer tutucuyla değiştirilir,
// model çıktısındaki yer tutucular geri açılır. Hem KVKK (en az veri) hem eşleşmede isim/kimlik önyargısını azaltmak için.
// shortcut: ad-soyad gizlenmez (CV'de nerede olduğu kuralla güvenilir bulunamıyor); ileride kullanıcının hesap adıyla eklenebilir.

export type PiiMap = Map<string, string>;

const EMAIL = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi;
// Kişiyi gösteren profil adresleri (linkedin.com/in/ad-soyad gibi); firma/proje adresleri gizlenmez.
const PROFILE_URL = /(?:https?:\/\/)?(?:[a-z]{2,3}\.)?(?:linkedin\.com\/in|github\.com|gitlab\.com|twitter\.com|x\.com|instagram\.com|facebook\.com|medium\.com\/@?)\/?[^\s,;)>\]]+/gi;
// Telefon: isteğe bağlı ülke kodu + 10 hane (3-3-2-2 ya da bitişik). Yıllar/tarih aralıkları (8 hane) eşleşmez.
const PHONE = /(?<![\p{L}\p{N}+(])(?:\+\d{1,3}[\s.-]?)?(?:0\s?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{2}[\s.-]?\d{2}(?![\p{L}\p{N}])/gu;
// TC kimlik no: 11 hane, 0 ile başlamaz, son hane çift.
const TCKN = /(?<!\d)[1-9]\d{9}[02468](?!\d)/g;

/** Metni gizler; aynı değer aynı yer tutucuyu alır. */
export function maskPii(text: string): { text: string; map: PiiMap } {
  const map: PiiMap = new Map();
  const back = new Map<string, string>();
  const sub = (kind: string) => (m: string) => {
    const hit = back.get(m);
    if (hit) return hit;
    const token = `[${kind}_${back.size + 1}]`;
    back.set(m, token);
    map.set(token, m);
    return token;
  };
  const out = text.replace(EMAIL, sub("EPOSTA")).replace(PROFILE_URL, sub("PROFIL")).replace(TCKN, sub("TCKN")).replace(PHONE, sub("TEL"));
  return { text: out, map };
}

/** Yer tutucuları (dizelerde, iç içe nesne/dizilerde) özgün değerle değiştirir. */
export function unmaskPii<T>(value: T, map: PiiMap): T {
  if (!map.size) return value;
  const fix = (v: unknown): unknown => {
    if (typeof v === "string") return v.replace(/\[(?:EPOSTA|PROFIL|TCKN|TEL)_\d+\]/g, (t) => map.get(t) ?? t);
    if (Array.isArray(v)) return v.map(fix);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fix(x)]));
    return v;
  };
  return fix(value) as T;
}
