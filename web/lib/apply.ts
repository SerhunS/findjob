// "Nasıl başvurulur": ilan/firma verisinden başvuru yolu. Mail biliniyorsa mailto, yoksa özgün ilan bağlantısı.
import type { Lang } from "./cv-doc";

const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi;
const NOREPLY = /^(no-?reply|do-?not-?reply|donotreply|mailer-daemon)@/i;

export const emailsIn = (text: string | null | undefined): string[] =>
  [...new Set((text ?? "").match(EMAIL_RE)?.map((e) => e.toLowerCase()) ?? [])].filter((e) => !NOREPLY.test(e));

const SOURCES: Record<string, string> = { kariyer: "kariyer.net", linkedin: "LinkedIn", greenhouse: "Greenhouse", lever: "Lever", ashby: "Ashby", workable: "Workable", smartrecruiters: "SmartRecruiters", recruitee: "Recruitee", teamtailor: "Teamtailor", personio: "Personio", remotive: "Remotive", remoteok: "RemoteOK", arbeitnow: "Arbeitnow" };

/** Kaynak etiketi: "greenhouse:acme" -> "Greenhouse"; bilinmeyen -> "firma sayfası". */
export function sourceLabel(source: string, url = ""): string {
  if (/linkedin\.com/i.test(url)) return "LinkedIn";
  return SOURCES[source.split(":")[0]] ?? "firma sayfası";
}

export type ApplyMethod = { kind: "mail"; to: string } | { kind: "link"; url: string; label: string };

/** Öncelik: ilan metnindeki mail, sonra firma kanıtındaki mail, sonra ilan bağlantısı. */
export function detectApply(o: { source: string; url: string; description: string | null; evidenceEmails: string[] }): ApplyMethod {
  const to = emailsIn(o.description)[0] ?? o.evidenceEmails.filter((e) => !NOREPLY.test(e))[0];
  if (to) return { kind: "mail", to: to.toLowerCase() };
  return { kind: "link", url: o.url, label: sourceLabel(o.source, o.url) };
}

export const mailSubject = (lang: Lang, jobTitle: string) => (lang === "en" ? `Application: ${jobTitle}` : `Başvuru: ${jobTitle}`);

export const MAILTO_MAX = 1800;

/** mailto: adresi; çok uzunsa gövde sondan kısaltılır (tarayıcı/mail uygulaması sınırları). */
export function buildMailto(to: string, subject: string, body: string): string {
  const mk = (b: string) => `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(b)}`;
  let b = body;
  while (mk(b).length > MAILTO_MAX && b.length > 0) b = b.slice(0, Math.floor(b.length * 0.85)).replace(/\s+\S*$/, "");
  return mk(b);
}
