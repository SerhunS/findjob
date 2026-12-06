// BM25 (bağımlılıksız): profil metni sorgu, ilanlar belge. Set içi normalleştirme: puan ilan kümesine göre 0..1.
import { terms } from "./tokens";

const K1 = 1.2;
const B = 0.75;
const MAX_QUERY_TERMS = 80;
const FLOOR = 0.25; // kümedeki en iyi ilan bile kuramsal tavanın %25'inin altındaysa tam puan almaz

export type Doc = { tf: Map<string, number>; len: number };
export type Query = Map<string, number>;

export function docOf(text: string): Doc {
  const tf = new Map<string, number>();
  let len = 0;
  for (const t of terms(text)) {
    tf.set(t, (tf.get(t) ?? 0) + 1);
    len++;
  }
  return { tf, len };
}

/** En sık geçen MAX_QUERY_TERMS terim; sayı (qtf) sorgu ağırlığıdır. */
export function queryOf(text: string): Query {
  const tf = docOf(text).tf;
  return new Map([...tf.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, MAX_QUERY_TERMS));
}

/** Her ilan için 0..1 benzerlik: ham BM25 / max(kümedeki en yüksek ham, tavanın %25'i). Boş sorgu ya da boş küme 0. */
export function bm25Scores(q: Query, docs: Doc[]): number[] {
  const n = docs.length;
  if (!n || !q.size) return docs.map(() => 0);
  const df = new Map<string, number>();
  let total = 0;
  for (const d of docs) {
    total += d.len;
    for (const t of d.tf.keys()) if (q.has(t)) df.set(t, (df.get(t) ?? 0) + 1);
  }
  const avg = total / n || 1;
  const idf = (t: string) => Math.log(1 + (n - (df.get(t) ?? 0) + 0.5) / ((df.get(t) ?? 0) + 0.5));
  let ub = 0;
  for (const [t, qtf] of q) ub += idf(t) * (1 + Math.log(qtf)) * (K1 + 1);
  const raw = docs.map((d) => {
    let s = 0;
    for (const [t, qtf] of q) {
      const f = d.tf.get(t);
      if (f) s += idf(t) * (1 + Math.log(qtf)) * ((f * (K1 + 1)) / (f + K1 * (1 - B + (B * d.len) / avg)));
    }
    return s;
  });
  const denom = Math.max(Math.max(...raw), FLOOR * ub);
  return raw.map((r) => Math.min(1, r / denom));
}
