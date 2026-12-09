// Firmaya genel başvuru belgeleri: kullanıcının en uygun alanındaki CV (PDF+Word) ve kısa mail; job_id null, company_id dolu.
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { db } from "../db";
import { company, companyEvidence, document, fact, profile, user } from "../db/schema";
import { aiAvailable } from "./ai";
import { companyLabel } from "./company-name";
import { buildCvDoc, chooseCvField } from "./cv-doc";
import { cvDocx, cvPdf, DOCX_MIME, PDF_MIME } from "./cv-render";
import { slug, type GenResult } from "./documents";
import { companyLang, composeGeneralMail, generalInput, pickGeneralEmail } from "./general-mail";

/** Firmanın genel başvuru adresi (doğrulanmış kanıttan). */
export async function generalEmail(companyId: string): Promise<string | null> {
  const rows = await db.select({ v: companyEvidence.value }).from(companyEvidence).where(and(eq(companyEvidence.companyId, companyId), eq(companyEvidence.kind, "email"))).orderBy(asc(companyEvidence.createdAt));
  return pickGeneralEmail(rows.map((r) => r.v));
}

export async function generateGeneralDocs(userId: string, companyId: string): Promise<GenResult> {
  const [c] = await db.select().from(company).where(eq(company.id, companyId));
  if (!c) return { error: "Firma bulunamadı." };
  const [[u], [prof], facts, ev] = await Promise.all([
    db.select({ name: user.name }).from(user).where(eq(user.id, userId)),
    db.select().from(profile).where(eq(profile.userId, userId)),
    db.select({ id: fact.id, kind: fact.kind, data: fact.data }).from(fact).where(eq(fact.userId, userId)).orderBy(asc(fact.sort), asc(fact.createdAt)),
    db.select({ k: companyEvidence.kind, v: companyEvidence.value }).from(companyEvidence).where(eq(companyEvidence.companyId, companyId)),
  ]);
  if (!facts.length) return { error: "Önce profilindeki Gerçekler bölümüne en az bir kayıt ekle; belgeler yalnızca onlardan hazırlanır." };

  const emails = ev.filter((e) => e.k === "email").map((e) => e.v);
  const lang = companyLang({ country: c.country, website: c.website ?? ev.find((e) => e.k === "website")?.v ?? null, emails });
  const fields = prof?.fields ?? [];
  const field = chooseCvField(fields, []);
  const cvData = buildCvDoc({ name: u.name, facts, field }, { sectionOrder: prof?.cvSectionOrder });
  const [pdf, docx] = await Promise.all([cvPdf(cvData), cvDocx(cvData)]);
  const mail = await composeGeneralMail(generalInput({ lang, name: u.name, company: companyLabel(c), fields, profession: prof?.profession, facts, links: cvData.links }), { useAi: aiAvailable() && !!prof?.aiConsent });

  const base = `cv-${slug(u.name)}-${slug(companyLabel(c))}`;
  const common = { userId, companyId, jobId: null, field };
  await db.transaction(async (tx) => {
    await tx.delete(document).where(and(eq(document.userId, userId), eq(document.companyId, companyId), isNull(document.jobId), inArray(document.kind, ["cv_pdf", "cv_docx", "mail"])));
    await tx.insert(document).values([
      { ...common, id: randomUUID(), kind: "cv_pdf", filename: `${base}.pdf`, mime: PDF_MIME, bytes: Buffer.from(pdf) },
      { ...common, id: randomUUID(), kind: "cv_docx", filename: `${base}.docx`, mime: DOCX_MIME, bytes: docx },
      { ...common, id: randomUUID(), kind: "mail", filename: `${base}-mail.txt`, mime: "text/plain; charset=utf-8", body: mail.text },
    ]);
  });
  return { ok: true };
}
