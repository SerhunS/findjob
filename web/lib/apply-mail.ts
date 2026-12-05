// Başvuru maili: ≤120 sözcük, ilanın dilinde, yalnızca kullanıcının gerçeklerinden. Yapay zekâ önerir; her çıktı doğrulanır, olmazsa kural şablonu.
import { aiChat } from "./ai";
import { fold } from "./cv-extract";
import type { FactRow, Lang } from "./cv-doc";

export const MAIL_MAX_WORDS = 120;
export type MailInput = { lang: Lang; name: string; jobTitle: string; company: string | null; where: string; ad: string; facts: FactRow[]; links: string[] };

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x.trim()) : []);
const rec = (d: unknown) => (d && typeof d === "object" ? (d as Record<string, unknown>) : {});
const wordsOf = (s: string) => fold(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 3);
export const countWords = (s: string) => s.split(/\s+/).filter(Boolean).length;

const KIND_RANK: Record<string, number> = { experience: 4, project: 3, skill: 2, education: 1, certificate: 0 };
const CLAIM_KINDS = Object.keys(KIND_RANK);

/** Her gerçekten tek satırlık iddia; ilanda geçen becerileri öne alır. */
export function claimOf(f: FactRow, adWords: Set<string>, lang: Lang): string {
  const d = rec(f.data);
  switch (f.kind) {
    case "experience":
      return [str(d.title), str(d.company)].filter(Boolean).join(", ");
    case "project":
      return `${str(d.name)}: ${str(d.description).split(/[.!?\n]/)[0].split(/\s+/).slice(0, 12).join(" ")}`;
    case "skill": {
      const items = list(d.items);
      const hit = items.filter((i) => wordsOf(i).some((w) => adWords.has(w)) || adWords.has(fold(i)));
      return `${lang === "en" ? "Skills" : "Beceriler"}: ${(hit.length ? hit : items).slice(0, 5).join(", ")}`;
    }
    case "education":
      return [str(d.degree), str(d.school)].filter(Boolean).join(", ");
    default:
      return str(d.name);
  }
}

/** İlanla en çok sözcük paylaşan 2–3 gerçek (yoksa en güçlü türler). */
export function rankFacts(facts: FactRow[], ad: string, max = 3): FactRow[] {
  const adWords = new Set(wordsOf(ad));
  const score = (f: FactRow) => [...new Set(wordsOf(JSON.stringify(f.data)))].filter((w) => adWords.has(w)).length;
  return facts
    .filter((f) => CLAIM_KINDS.includes(f.kind))
    .map((f) => ({ f, s: score(f), r: KIND_RANK[f.kind] }))
    .sort((x, y) => y.s - x.s || y.r - x.r)
    .slice(0, max)
    .map((x) => x.f);
}

const T = {
  tr: {
    hello: "Merhaba,",
    intro: (t: string, c: string | null, w: string) => `${c ? `${c} firmasının ` : ""}${t} ilanını ${w} gördüm ve başvurmak istiyorum.`,
    lead: "Öne çıkan yönlerim:",
    cv: "CV'm ektedir.",
    bye: "Saygılarımla,",
  },
  en: {
    hello: "Hello,",
    intro: (t: string, c: string | null, w: string) => `I saw the ${t} position${c ? ` at ${c}` : ""} ${w} and would like to apply.`,
    lead: "Relevant highlights:",
    cv: "Please find my CV attached.",
    bye: "Best regards,",
  },
};
const FIXED = Object.values(T).flatMap((t) => [t.hello, t.lead, t.cv, t.bye, t.intro("", null, "")]).join(" ");
const ATTACH_RE = /ektedir|attached/i;

const signature = (i: MailInput, withLinks = true) => [T[i.lang].bye, i.name, ...(withLinks ? i.links : [])].join("\n");

/** Kural tabanlı şablon; sözcük sınırını aşarsa önce iddialar, sonra bağlantılar atılır. */
export function ruleMail(i: MailInput): string {
  const t = T[i.lang];
  const adWords = new Set(wordsOf(i.ad));
  const claims = rankFacts(i.facts, i.ad).map((f) => claimOf(f, adWords, i.lang)).filter(Boolean);
  const build = (n: number, links: boolean) =>
    [t.hello, t.intro(i.jobTitle, i.company, i.where), ...(n ? [[t.lead, ...claims.slice(0, n).map((c) => `- ${c}`)].join("\n")] : []), t.cv, signature(i, links)].join("\n\n");
  for (let n = claims.length; n >= 0; n--) if (countWords(build(n, true)) <= MAIL_MAX_WORDS) return build(n, true);
  return build(0, false);
}

/** Yapay zekâ metni güvenilmez: uzunluk, "ektedir" cümlesi, sayılar/özel adlar kaynakta, sözcüklerin %60'ı kaynakta. */
export function validateMailBody(body: string, i: MailInput): boolean {
  if (!ATTACH_RE.test(body) || countWords(`${body}\n\n${signature(i)}`) > MAIL_MAX_WORDS) return false;
  const srcText = fold([i.ad, i.jobTitle, i.company ?? "", i.where, i.name, JSON.stringify(i.facts.map((f) => f.data)), FIXED].join(" "));
  const src = new Set(wordsOf(srcText));
  let known = 0;
  let long = 0;
  for (const m of body.matchAll(/[\p{L}\p{N}][\p{L}\p{N}+#.'-]*/gu)) {
    const raw = m[0];
    const w = fold(raw).split("'")[0].replace(/[.-]+$/, ""); // "Acme'de" -> "acme"
    const sentenceStart = !/\S/.test(body.slice(0, m.index)) || /[.!?:\n][\s\-•]*$/.test(body.slice(0, m.index));
    const unknown = !srcText.includes(w);
    if (unknown && (/\d/.test(raw) || (!sentenceStart && /^\p{Lu}/u.test(raw)))) return false;
    if (w.length > 3) {
      long++;
      if (src.has(w)) known++;
    }
  }
  return long === 0 || known / long >= 0.6;
}

const PROMPT = (i: MailInput) =>
  `Write a short job application email in ${i.lang === "en" ? "English" : "Turkish"}, at most 90 words, WITHOUT a signature.
Order: greeting; where the position "${i.jobTitle}" was seen (${i.where}); 2-3 of the candidate's facts most relevant to the ad; the sentence "${T[i.lang].cv}".
Use ONLY the facts given. Never invent years, employers, skills, numbers or claims. Reply as JSON: {"body":"..."}.`;

/** Önce yapay zekâ (varsa ve izin verildiyse), geçersizse/null ise kural şablonu. */
export async function composeMail(i: MailInput, o: { useAi: boolean; fetchImpl?: typeof fetch }): Promise<{ text: string; source: "ai" | "rules" }> {
  if (o.useAi) {
    const adWords = new Set(wordsOf(i.ad));
    const facts = rankFacts(i.facts, i.ad, 6).map((f) => `- ${claimOf(f, adWords, i.lang)}`).join("\n");
    const out = await aiChat({ system: PROMPT(i), user: `Position: ${i.jobTitle}\nCompany: ${i.company ?? "-"}\nAd:\n${i.ad.slice(0, 2500)}\n\nCandidate facts:\n${facts}`, json: true, temperature: 0.2, fetchImpl: o.fetchImpl });
    const body = out && typeof out === "object" ? str((out as { body?: unknown }).body) : "";
    if (body && validateMailBody(body, i)) return { text: `${body}\n\n${signature(i)}`, source: "ai" };
  }
  return { text: ruleMail(i), source: "rules" };
}
