// Metin işleme ortak parçaları: belirteçleme, durak sözcükler, basit gövdeleme. Puanlayıcı (beceri + BM25) kullanır.
import { norm } from "./seniority";

/** Küçük harf, aksansız belirteçler. "c++", "c#" korunur; ".net" -> "dotnet", "node.js" -> "node js", "ci/cd" -> "ci", "cd". */
export function tokenize(text: string): string[] {
  const t = norm(text)
    .replace(/(^|[^a-z0-9])\.net\b/g, "$1dotnet")
    .replace(/\b(asp|vb)\.net\b/g, "$1net")
    .replace(/\.js\b/g, " js")
    .replace(/['’`´]/g, " ");
  return t.match(/[a-z0-9]+(?:[+#]+|(?:\.[a-z0-9]+)+)?/g) ?? [];
}

/** Türkçe çekim ekleri (norm sonrası: ı->i, ü->u ...). Beceri adının sonuna eklenince aynı beceri sayılır ("Docker'ı", "Pythonda"). */
export const TR_SUFFIX = /^(?:lar|ler|lari|leri|larin|lerin|in|un|nin|nun|de|da|te|ta|den|dan|ten|tan|nde|nda|si|su|i|u|e|a|ni|yi|yu|ya|ye|la|le|yla|yle|inde|inda|sinde|sinda)$/;

/** `tok`, `base` + Türkçe ek ise true (base >= 5 harf). */
export const sameWord = (tok: string, base: string): boolean => tok === base || (base.length >= 5 && tok.length > base.length && tok.startsWith(base) && TR_SUFFIX.test(tok.slice(base.length)));

const STOP_TR = "ve ile icin bir bu su o olarak olan olan gibi veya ya da de da mi mu ki ise en cok daha her tum hem kadar sonra once uzere ayni diger ancak fakat ama ise ile ise biz siz sizin bizim bize size bizi sizi ekibimize ekibimiz arayis arayisindayiz aramaktayiz ariyoruz olmak olmasi olmali sahip tercihen deneyim bilgi bilgisi yapmak yapma etmek etme ilgili uzerinde konusunda alaninda ile ise isim sirket firma pozisyon pozisyonu aday adaylar aranan nitelikler sorumluluklar gorev gorevler yil yillik".split(" ");
const STOP_EN = "the a an and or of to in on for with at by from as is are be been was were will would can could should may might must our your their its this that these those we you they it he she who which what when where how not no yes all any each more most other such than then so if but about into over under up out just also very per via etc are have has had do does did being able looking join work working experience years year team role position candidate candidates ideal strong good great excellent plus including include includes within across us".split(" ");
export const STOP = new Set([...STOP_TR, ...STOP_EN]);

const EN_SUFFIX: [string, string][] = [["ies", "y"], ["ing", ""], ["ers", ""], ["ed", ""], ["es", ""], ["s", ""]];
const TR_STEM = ["lerin", "larin", "leri", "lari", "ler", "lar", "nin", "nun", "den", "dan", "ten", "tan", "si", "su"];

// shortcut: gövdeleme kaba ve tutucu: yalnızca çoğul/hal ekleri, kök >= 4 harf. Hata payı kabul: aynı kural profil ve ilana uygulanır, tutarlı olur.
export function stem(w: string): string {
  if (w.length < 6 || /\d/.test(w)) return w;
  for (const [suf, rep] of EN_SUFFIX) {
    if (w.endsWith(suf) && !w.endsWith("ss") && w.length - suf.length >= 4) return w.slice(0, -suf.length) + rep;
  }
  for (const suf of TR_STEM) if (w.endsWith(suf) && w.length - suf.length >= 4) return w.slice(0, -suf.length);
  return w;
}

/** BM25 için: belirteç -> durak sözcük ve 1 harfliler atılır, gövdelenir. */
export const terms = (text: string): string[] => tokenize(text).filter((t) => t.length > 1 && !STOP.has(t) && !/^\d+$/.test(t)).map(stem);
