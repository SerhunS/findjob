// İlana özel başvuru belgeleri: CV (PDF + Word) ve mail. Yalnızca sunucuda; her yeniden üretim önceki belgelerin yerini alır.
import { and, asc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { db } from "../db";
import { application, companyEvidence, cv, document, fact, job, jobCv, profile, user } from "../db/schema";
import { aiAvailable } from "./ai";
import { displayCompanyName } from "./company-name";
import { composeMail } from "./apply-mail";
import { sourceLabel } from "./apply";
import { buildCvDoc, chooseCvField, detectLang, type CvDoc } from "./cv-doc";
import { cvDocx, cvPdf, DOCX_MIME, PDF_MIME } from "./cv-render";

export const slug = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ı/g, "i").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase().slice(0, 40) || "x";
const GENERATED = ["cv_pdf", "cv_docx", "mail"];

/** İlana özel CV dosyalarının adı: cv-<ad>-<firma ya da unvan>. */
export const cvBase = (name: string, row: { companyName: string | null; title: string }) => `cv-${slug(name)}-${slug(displayCompanyName(row.companyName) || row.title)}`;

/** Bir CV'nin PDF + Word belge satırları (id'ler yeni). */
export async function cvDocumentRows(cvData: CvDoc, c: { userId: string; jobId: string; companyId: string | null; field: string; base: string }) {
  const [pdf, docx] = await Promise.all([cvPdf(cvData), cvDocx(cvData)]);
  const { base, ...common } = c;
  return [
    { ...common, id: randomUUID(), kind: "cv_pdf", filename: `${base}.pdf`, mime: PDF_MIME, bytes: Buffer.from(pdf) },
    { ...common, id: randomUUID(), kind: "cv_docx", filename: `${base}.docx`, mime: DOCX_MIME, bytes: docx },
  ];
}

export type GenResult = { error: string } | { ok: true };

export async function generateApplicationDocs(userId: string, jobId: string): Promise<GenResult> {
  const [row] = await db.select().from(job).where(eq(job.id, jobId));
  if (!row) return { error: "İlan bulunamadı." };
  const [[u], [prof], facts] = await Promise.all([
    db.select({ name: user.name }).from(user).where(eq(user.id, userId)),
    db.select().from(profile).where(eq(profile.userId, userId)),
    db.select({ id: fact.id, kind: fact.kind, data: fact.data }).from(fact).where(eq(fact.userId, userId)).orderBy(asc(fact.sort), asc(fact.createdAt)),
  ]);
  if (!facts.length) return { error: "Önce profilindeki Gerçekler bölümüne en az bir kayıt ekle; belgeler yalnızca onlardan hazırlanır." };

  const ad = [row.title, row.description ?? ""].join("\n");
  const lang = detectLang(ad);
  const field = chooseCvField(prof?.fields ?? [], row.fields);
  const general = buildCvDoc({ name: u.name, facts, field }, { sectionOrder: prof?.cvSectionOrder });
  // Bu ilan için kaydedilmiş ilana özel CV varsa belgeler ondan, yoksa genel CV'den üretilir.
  const [saved] = await db.select({ content: jobCv.content }).from(jobCv).where(and(eq(jobCv.userId, userId), eq(jobCv.jobId, jobId), isNotNull(jobCv.savedAt)));
  const cvData = saved ? (saved.content as CvDoc) : general;
  const where = lang === "en" ? `on ${sourceLabel(row.source, row.url)}` : `${sourceLabel(row.source, row.url)} üzerinde`;
  const mail = await composeMail(
    { lang, name: u.name, jobTitle: row.title, company: displayCompanyName(row.companyName) || null, where, ad, facts, links: cvData.links },
    { useAi: aiAvailable() && !!prof?.aiConsent },
  );

  const base = cvBase(u.name, row);
  const common = { userId, jobId, companyId: row.companyId, field };
  const files = await cvDocumentRows(cvData, { ...common, base });
  await db.transaction(async (tx) => {
    await tx.delete(document).where(and(eq(document.userId, userId), eq(document.jobId, jobId), inArray(document.kind, GENERATED)));
    await tx.insert(document).values([
      ...files,
      { ...common, id: randomUUID(), kind: "mail", filename: `${base}-mail.txt`, mime: "text/plain; charset=utf-8", body: mail.text },
    ]);
    // cv tablosu: rol başına son içerik; elle düzenlenmiş CV'nin üzerine yazılmaz.
    const [c] = await tx
      .insert(cv)
      .values({ id: randomUUID(), userId, field, title: general.headline || "Genel CV", content: general })
      .onConflictDoUpdate({ target: [cv.userId, cv.field], set: { content: general, updatedAt: new Date() }, setWhere: eq(cv.manuallyEdited, false) })
      .returning({ id: cv.id });
    await tx.insert(application).values({ id: randomUUID(), userId, jobId, cvId: c.id, status: "prepared" }).onConflictDoNothing();
  });
  return { ok: true };
}

/** Liste için belge üstverisi (bayt içermez). */
export const docMeta = {
  id: document.id,
  jobId: document.jobId,
  companyId: document.companyId,
  kind: document.kind,
  filename: document.filename,
  body: document.body,
  createdAt: document.createdAt,
};

export type Meta = { id: string; kind: string; filename: string; body: string | null; jobId: string | null; companyId: string | null; createdAt: Date };
export async function docsByJob(userId: string, jobIds: string[]): Promise<Map<string, Meta[]>> {
  const m = new Map<string, Meta[]>();
  if (!jobIds.length) return m;
  const rows = await db.select(docMeta).from(document).where(and(eq(document.userId, userId), inArray(document.jobId, jobIds))).orderBy(asc(document.kind));
  for (const r of rows) m.set(r.jobId!, [...(m.get(r.jobId!) ?? []), r]);
  return m;
}

/** Firma kanıtındaki e-postalar (başvuru adresi adayı). */
export async function emailsByCompany(companyIds: string[]): Promise<Map<string, string[]>> {
  const m = new Map<string, string[]>();
  const ids = companyIds.filter(Boolean);
  if (!ids.length) return m;
  const rows = await db.select({ c: companyEvidence.companyId, v: companyEvidence.value }).from(companyEvidence).where(and(inArray(companyEvidence.companyId, ids), eq(companyEvidence.kind, "email")));
  for (const r of rows) m.set(r.c, [...(m.get(r.c) ?? []), r.v]);
  return m;
}

/** Firmaya genel başvuru belgeleri (job_id null) ve bu firmaya gönderilmiş genel mailler. */
export async function generalDocsByCompany(userId: string, companyIds: string[]): Promise<Map<string, Meta[]>> {
  const m = new Map<string, Meta[]>();
  if (!companyIds.length) return m;
  const rows = await db.select(docMeta).from(document).where(and(eq(document.userId, userId), isNull(document.jobId), inArray(document.companyId, companyIds))).orderBy(asc(document.kind));
  for (const r of rows) m.set(r.companyId!, [...(m.get(r.companyId!) ?? []), r]);
  return m;
}

/** Firma kanıtları: e-postalar ve kariyer sayfaları. */
export async function evidenceByCompany(companyIds: string[]): Promise<Map<string, { emails: string[]; careers: string[] }>> {
  const m = new Map<string, { emails: string[]; careers: string[] }>();
  const ids = companyIds.filter(Boolean);
  if (!ids.length) return m;
  const rows = await db.select({ c: companyEvidence.companyId, k: companyEvidence.kind, v: companyEvidence.value }).from(companyEvidence).where(and(inArray(companyEvidence.companyId, ids), inArray(companyEvidence.kind, ["email", "careers"]))).orderBy(asc(companyEvidence.createdAt));
  for (const r of rows) {
    const e = m.get(r.c) ?? { emails: [], careers: [] };
    (r.k === "email" ? e.emails : e.careers).push(r.v);
    m.set(r.c, e);
  }
  return m;
}
