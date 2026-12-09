// Genel başvuru (ilansız firma): ≤120 sözcük, yalnızca kullanıcının gerçeklerinden. Yapay zekâ önerir, çıktı doğrulanır; olmazsa kural şablonu.
import { aiChat } from "./ai";
import { claimOf, countWords, MAIL_MAX_WORDS, rankFacts, validateMailBody, type MailInput } from "./apply-mail";
import type { Lang } from "./cv-doc";
import { ALL_ENGINEERING, FIELDS, professionOf } from "./taxonomy";

/** HR/genel adres önceliği: ik@, hr@, kariyer@, careers@… yoksa ilk adres. Gelen liste zaten kanıt sırasında. */
const HR_RE = /^(ik|hr|insan|kariyer|career|careers|jobs|job|recruit|recruitment|talent|işe|ise)[a-z._-]*@/i;
export const pickGeneralEmail = (emails: string[]): string | null => emails.find((e) => HR_RE.test(e)) ?? emails[0] ?? null;

/** Varsayılan Türkçe; firma ülkesi Türkiye dışıysa ya da (ülke yoksa) site/e-posta alan adı .tr dışı ve yaygın yabancı uzantıysa İngilizce. */
export function companyLang(o: { country: string | null; website: string | null; emails: string[] }): Lang {
  if (o.country) return /^(tr|türkiye|turkiye|turkey)$/i.test(o.country.trim()) ? "tr" : "en";
  const hosts = [o.website ? safeHost(o.website) : "", ...o.emails.map((e) => e.split("@")[1] ?? "")].filter(Boolean);
  if (hosts.some((h) => /\.tr$/.test(h))) return "tr";
  // shortcut: ülke ve .tr ipucu yokken yalnız belirgin ülke uzantıları İngilizce sayılır (.com/.io belirsiz → Türkçe).
  return hosts.some((h) => /\.(uk|de|nl|fr|es|it|se|no|dk|fi|ie|ch|at|be|pl|us|ca|au|eu)$/.test(h)) ? "en" : "tr";
}
const safeHost = (u: string) => {
  try {
    return new URL(u).hostname.toLowerCase();
  } catch {
    return "";
  }
};

/** Profil alanları -> "Backend, Frontend, Mobil" (en çok 3). */
export function fieldsText(fields: string[], lang: Lang, profession?: string | null): string {
  if (!fields.length || fields.includes(ALL_ENGINEERING)) return professionOf(profession).mail[lang];
  return fields.slice(0, 3).map((f) => FIELDS.find((x) => x.id === f)?.label ?? f).join(", ");
}

const T = {
  tr: {
    hello: "Merhaba,",
    intro: (c: string | null, f: string) => `${c ? `${c} bünyesinde` : "Firmanız bünyesinde"} ${f} alanlarında değerlendirilebilecek pozisyonlar için genel başvurumu iletmek istiyorum.`,
    lead: "Öne çıkan yönlerim:",
    cv: "CV'm ektedir.",
    bye: "Saygılarımla,",
  },
  en: {
    hello: "Hello,",
    intro: (c: string | null, f: string) => `I would like to submit a general application for roles in ${f}${c ? ` at ${c}` : ""}.`,
    lead: "Relevant highlights:",
    cv: "Please find my CV attached.",
    bye: "Best regards,",
  },
};

export const generalSubject = (lang: Lang, company: string) => (lang === "en" ? `General application: ${company}` : `Genel başvuru: ${company}`);

/** Doğrulayıcı için kaynak: şablon cümlesi ve alan adları "bilinen" sayılsın diye ilan metni yerine geçer. */
export function generalInput(o: { lang: Lang; name: string; company: string; fields: string[]; profession?: string | null; facts: MailInput["facts"]; links: string[] }): MailInput {
  const f = fieldsText(o.fields, o.lang, o.profession);
  return { lang: o.lang, name: o.name, jobTitle: f, company: o.company, where: "", ad: `${T[o.lang].intro(o.company, f)} ${f}`, facts: o.facts, links: o.links };
}

const signature = (i: MailInput, links = true) => [T[i.lang].bye, i.name, ...(links ? i.links : [])].join("\n");

export function ruleGeneralMail(i: MailInput): string {
  const t = T[i.lang];
  const adWords = new Set<string>();
  const claims = rankFacts(i.facts, i.ad).map((f) => claimOf(f, adWords, i.lang)).filter(Boolean);
  const build = (n: number, links: boolean) =>
    [t.hello, t.intro(i.company, i.jobTitle), ...(n ? [[t.lead, ...claims.slice(0, n).map((c) => `- ${c}`)].join("\n")] : []), t.cv, signature(i, links)].join("\n\n");
  for (let n = claims.length; n >= 0; n--) if (countWords(build(n, true)) <= MAIL_MAX_WORDS) return build(n, true);
  return build(0, false);
}

const PROMPT = (i: MailInput) =>
  `Write a short GENERAL job application email (no specific position) in ${i.lang === "en" ? "English" : "Turkish"}, at most 90 words, WITHOUT a signature.
Order: greeting; one sentence saying it is a general application for roles in: ${i.jobTitle}; 2-3 of the candidate's facts; the sentence "${T[i.lang].cv}".
Use ONLY the facts given. Never invent years, employers, skills, numbers or claims. Reply as JSON: {"body":"..."}.`;

export async function composeGeneralMail(i: MailInput, o: { useAi: boolean; fetchImpl?: typeof fetch }): Promise<{ text: string; source: "ai" | "rules" }> {
  if (o.useAi) {
    const facts = rankFacts(i.facts, i.ad, 6).map((f) => `- ${claimOf(f, new Set(), i.lang)}`).join("\n");
    const out = await aiChat({ system: PROMPT(i), user: `Company: ${i.company ?? "-"}\nRoles in: ${i.jobTitle}\n\nCandidate facts:\n${facts}`, json: true, temperature: 0.2, fetchImpl: o.fetchImpl });
    const body = out && typeof out === "object" && typeof (out as { body?: unknown }).body === "string" ? (out as { body: string }).body.trim() : "";
    if (body && validateMailBody(body, i)) return { text: `${body}\n\n${signature(i)}`, source: "ai" };
  }
  return { text: ruleGeneralMail(i), source: "rules" };
}
