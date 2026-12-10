// Doğrulamanın saf (ağsız, veritabansız) ayrıştırma işlevleri; lib/verify.ts bunları kullanır.
import { normalizeCompanyName } from "../collect/normalize";
import { norm } from "./seniority";

export const APPLY_METHODS = ["email", "ats", "kariyer.net", "linkedin", "site"] as const;
export type ApplyMethod = (typeof APPLY_METHODS)[number];

// --- e-posta ---------------------------------------------------------------
const EMAIL_RE = /[a-z0-9][a-z0-9._%+-]*@[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi;
const IGNORE_LOCAL = /^(no-?reply|do-?not-?reply|donotreply|mailer-daemon|postmaster|webmaster|abuse|privacy|dpo|kvkk|unsubscribe)/i;
const IGNORE_DOMAIN = /(^|\.)(example\.(com|org)|sentry\.io|wixpress\.com|sentry-next\.wixpress\.com|schema\.org|domain\.com|email\.com)$/i;
const FILE_TLD = /\.(png|jpe?g|gif|svg|webp|avif|ico|css|js|woff2?|ttf)$/i;
const PREFERRED = ["hr", "ik", "insankaynaklari", "kariyer", "career", "careers", "jobs", "job", "recruitment", "recruiting", "talent", "basvuru", "info", "iletisim", "contact", "hello"];

/** Düşük sayı = daha çok işe alım benzeri. */
export function emailRank(email: string): number {
  const local = email.split("@")[0].toLowerCase().replace(/[._-]+/g, "");
  const i = PREFERRED.findIndex((p) => local === p || local.startsWith(p));
  return i === -1 ? PREFERRED.length : i;
}
export const isPreferredEmail = (email: string) => emailRank(email) < PREFERRED.indexOf("info"); // hr/ik/kariyer/jobs… ("info" ve sonrası genel adres sayılır)

/** mailto: bağlantıları ve görünür metindeki adresler; sahte (görsel adı, noreply) elenir; tercihe göre sıralı, tekrarsız. */
export function extractEmails(text: string): string[] {
  const src = text.replace(/&#64;|&commat;|\s*(?:\[at\]|\(at\))\s*/gi, "@").replace(/%40/g, "@");
  const seen = new Map<string, number>();
  for (const m of src.match(EMAIL_RE) ?? []) {
    const e = m.toLowerCase().replace(/[.]+$/, "");
    const [local, domain] = e.split("@");
    if (!local || !domain || FILE_TLD.test(domain) || /@\d+x\b/.test(e) || IGNORE_LOCAL.test(local) || IGNORE_DOMAIN.test(domain)) continue;
    if (!seen.has(e)) seen.set(e, emailRank(e));
  }
  return [...seen.entries()].sort((a, b) => a[1] - b[1]).map(([e]) => e);
}

// --- web sitesi ------------------------------------------------------------
const SKIP_HOSTS = /(^|\.)(greenhouse\.io|lever\.co|ashbyhq\.com|kariyer\.net|linkedin\.com|facebook\.com|instagram\.com|twitter\.com|x\.com|youtube\.com|github\.com|google\.com|goo\.gl|bit\.ly|t\.co|medium\.com|workable\.com|smartrecruiters\.com|breezy\.hr|bamboohr\.com|remotive\.com|remoteok\.com|arbeitnow\.com|recruitee\.com|teamtailor\.com|personio\.(?:de|com)|notion\.site|apple\.com|play\.google\.com)$/i;

/** SSRF koruması: yalnızca genel alan adları; IP, localhost, noktasız ve iç ağ adları reddedilir. */
export function isPublicUrl(raw: string): boolean {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  const h = u.hostname.toLowerCase();
  if (u.protocol !== "https:" && u.protocol !== "http:") return false;
  if (!h.includes(".") || h.startsWith("[") || /^\d+\.\d+\.\d+\.\d+$/.test(h)) return false;
  return !/(^|\.)(localhost|local|internal|lan|home|corp|intranet)$/.test(h);
}

const compact = (s: string) => norm(s).replace(/[^a-z0-9]+/g, "");

/** Açıklamadaki ilk "kurumsal görünen" bağlantı (ATS, sosyal medya, kısaltıcılar hariç). */
export function linksInText(text: string | null | undefined): string[] {
  const out: string[] = [];
  for (const m of (text ?? "").match(/https?:\/\/[^\s"'<>)\]]+/gi) ?? []) {
    try {
      const u = new URL(m.replace(/[.,;]+$/, ""));
      if (isPublicUrl(u.href) && !SKIP_HOSTS.test(u.hostname) && !out.includes(u.origin)) out.push(u.origin);
    } catch {
      /* bozuk bağlantı */
    }
  }
  return out;
}

/** Aday adresler sırayla denenir: kayıtlı site/alan adı, açıklamadaki bağlantılar, ad tahmini (.com / .com.tr). */
export function websiteCandidates(c: { name: string; website?: string | null; domain?: string | null }, description: string | null | undefined, tr: boolean): string[] {
  const out: string[] = [];
  const add = (u: string | null | undefined) => {
    if (!u) return;
    const url = /^https?:\/\//i.test(u) ? u : `https://${u}`;
    if (isPublicUrl(url)) {
      const o = new URL(url).origin;
      if (!out.includes(o)) out.push(o);
    }
  };
  add(c.website);
  add(c.domain);
  linksInText(description).slice(0, 1).forEach(add);
  const n = compact(normalizeCompanyName(c.name) ?? "");
  if (n.length >= 3 && n.length <= 40) for (const tld of tr ? ["com.tr", "com"] : ["com", "com.tr"]) add(`https://${n}.${tld}`);
  return out;
}

const stripTags = (s: string) => s.replace(/<[^>]+>/g, " ");
export function pageBrandText(html: string): string {
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "";
  const site = /<meta[^>]+(?:property=["']og:site_name["']|name=["']application-name["'])[^>]*content=["']([^"']*)["']/i.exec(html)?.[1] ?? "";
  const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1] ?? "";
  return stripTags(`${title} ${site} ${h1}`);
}

/** Tahmin edilen siteyi kabul etmek için: başlık/marka metni firma adını içermeli. */
export function brandMatches(html: string, companyName: string): boolean {
  const n = compact(normalizeCompanyName(companyName) ?? "");
  return n.length >= 3 && compact(pageBrandText(html)).includes(n);
}

/** Ana sayfadaki kariyer bağlantısı (mutlak adrese çevrilir, aynı site/alt alan adı). */
export function findCareersLink(html: string, base: string): string | null {
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const hay = `${m[1]} ${stripTags(m[2])}`.toLowerCase();
    if (!/(^|[\s/._-])(careers?|kariyer|jobs?|is-ilanlari|acik-pozisyonlar|join-us)([\s/._-]|$)/.test(norm(hay))) continue;
    try {
      const u = new URL(m[1], base);
      if (isPublicUrl(u.href)) return u.origin + u.pathname.replace(/\/+$/, "");
    } catch {
      /* bozuk bağlantı */
    }
  }
  return null;
}

/** ATS kaynağından ("greenhouse:acme") herkese açık pano adresi. */
export function atsBoardUrl(source: string): string | null {
  const [type, slug] = source.split(":");
  if (!slug) return null;
  const s = encodeURIComponent(slug);
  if (type === "greenhouse") return `https://boards.greenhouse.io/${s}`;
  if (type === "lever") return `https://jobs.lever.co/${s}`;
  if (type === "ashby") return `https://jobs.ashbyhq.com/${s}`;
  return null;
}

// --- ilan ------------------------------------------------------------------
const CLOSED_TEXT = [
  /ilan\s+yayından\s+kaldırıl/i,
  /ilan\s+yayında\s+değil/i,
  /bu\s+ilan\s+(artık\s+)?(yayında\s+değil|sona\s+ermiş|kapanmış)/i,
  /başvurular\s+(sona\s+erdi|kapandı)/i,
  /no\s+longer\s+(accepting|available|open)/i,
  /(job|position|role|posting)\s+(has\s+been\s+|is\s+)?(filled|closed|removed|expired)/i,
  /this\s+job\s+(is\s+)?(no\s+longer|not\s+available)/i,
  /job\s+not\s+found/i,
];
export function isClosedPage(status: number, text: string): boolean {
  if (status === 404 || status === 410) return true;
  return status >= 200 && status < 300 && CLOSED_TEXT.some((r) => r.test(stripTags(text).replace(/\s+/g, " ")));
}

/** Başvuru yöntemi. Tercihli (ik/kariyer/jobs…) e-posta her şeyden önce gelir; yoksa adresin türüne bakılır; en sonda herhangi bir e-posta. */
export function detectApplyMethod(j: { url: string; source: string; description?: string | null }): { method: ApplyMethod; email: string | null } {
  const emails = extractEmails(j.description ?? "");
  const pref = emails.find(isPreferredEmail);
  if (pref) return { method: "email", email: pref };
  const host = (() => {
    try {
      return new URL(j.url).hostname.toLowerCase();
    } catch {
      return "";
    }
  })();
  if (/^(greenhouse|lever|ashby)/.test(j.source) || /(^|\.)(greenhouse\.io|lever\.co|ashbyhq\.com)$/.test(host)) return { method: "ats", email: null };
  if (j.source === "kariyer.net" || /(^|\.)kariyer\.net$/.test(host)) return { method: "kariyer.net", email: null };
  if (/(^|\.)linkedin\.com$/.test(host)) return { method: "linkedin", email: null };
  if (emails[0]) return { method: "email", email: emails[0] };
  return { method: "site", email: null };
}

// --- oylar -----------------------------------------------------------------
export type VoteStatus = "verified" | "disputed" | "unverified";
export const VOTE_STATUS_LABEL: Record<VoteStatus, string> = { verified: "Doğrulandı", disputed: "Tartışmalı", unverified: "Doğrulanmadı" };
/** Ortak havuz: yalnızca "doğru" → Doğrulandı; hem doğru hem yanlış → Tartışmalı; aksi halde Doğrulanmadı. */
export function voteStatus(ok: number, wrong: number): VoteStatus {
  return ok > 0 && wrong > 0 ? "disputed" : ok > 0 ? "verified" : "unverified";
}
