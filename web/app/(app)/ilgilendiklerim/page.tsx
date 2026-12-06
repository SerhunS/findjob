import { companyLabel, displayCompanyName } from "@/lib/company-name";
import type { Metadata } from "next";
import { Star } from "lucide-react";
import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import Link from "next/link";
import { ApplyBox, docHref, MailPreview } from "@/components/apply-docs";
import { EmptyState } from "@/components/empty-state";
import { InterestButton } from "@/components/interest-button";
import { APP_STATUS_LABEL } from "@/components/job-card";
import { PageHeader } from "@/components/page-header";
import { SubTabs } from "@/components/sub-tabs";
import { Badge } from "@/components/ui/badge";
import { db } from "@/db";
import { application, company, document, interest, job } from "@/db/schema";
import { GeneralApplyBox } from "@/components/general-apply";
import { docMeta, docsByJob, emailsByCompany, evidenceByCompany, generalDocsByCompany } from "@/lib/documents";
import { requireSession } from "@/lib/session";
import { ageTR } from "@/lib/utils";

export const metadata: Metadata = { title: "İlgilendiklerim" };

const TABS = [
  { key: "ilanlar", label: "İlanlar" },
  { key: "firmalar", label: "Firmalar" },
];

export default async function IlgilendiklerimPage({ searchParams }: { searchParams: Promise<{ sekme?: string }> }) {
  const { user } = await requireSession();
  const { sekme } = await searchParams;
  const active = sekme === "firmalar" ? "firmalar" : "ilanlar";
  const mine = (t: "job" | "company") => and(eq(interest.userId, user.id), eq(interest.targetType, t));

  const jobs =
    active === "ilanlar"
      ? await db
          .select({ job, status: application.status })
          .from(interest)
          .innerJoin(job, eq(job.id, interest.targetId))
          .leftJoin(application, and(eq(application.jobId, job.id), eq(application.userId, user.id)))
          .where(mine("job"))
          .orderBy(desc(interest.createdAt))
      : [];
  const [docMap, emailMap] = await Promise.all([docsByJob(user.id, jobs.map((r) => r.job.id)), emailsByCompany(jobs.map((r) => r.job.companyId ?? ""))]);

  const companies = active === "firmalar" ? await db.select({ c: company }).from(interest).innerJoin(company, eq(company.id, interest.targetId)).where(mine("company")).orderBy(desc(interest.createdAt)) : [];
  const coDocs = companies.length
    ? await db
        .select({ ...docMeta, jobTitle: job.title })
        .from(document)
        .leftJoin(job, eq(job.id, document.jobId))
        .where(and(eq(document.userId, user.id), inArray(document.companyId, companies.map((x) => x.c.id)), isNotNull(document.jobId), inArray(document.kind, ["cv_pdf", "cv_docx"])))
        .orderBy(desc(document.createdAt))
    : [];

  const [coEvidence, coGeneral] = companies.length ? await Promise.all([evidenceByCompany(companies.map((x) => x.c.id)), generalDocsByCompany(user.id, companies.map((x) => x.c.id))]) : [new Map<string, { emails: string[]; careers: string[] }>(), new Map()];

  const total = active === "ilanlar" ? jobs.length : companies.length;
  return (
    <>
      <PageHeader no="03" section="İLGİLENDİKLERİM" lead={active === "ilanlar" ? "İlgilendiğin" : "Hedef"} title={active === "ilanlar" ? "ilanlar" : "firmalar"} meta={`${total} kayıt`} />
      <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <SubTabs tabs={TABS} active={active} base="/ilgilendiklerim" label="İlgilendiklerim bölümleri" />
        {active === "ilanlar" &&
          (jobs.length === 0 ? (
            <EmptyState icon={<Star />} title="Henüz ilgilendiğin ilan yok.">
              İlan kartlarındaki <strong>İlgileniyorum</strong> düğmesiyle ilanları buraya ekle; belgeleri ve başvuru durumunu burada izle. <Link href="/ilanlar" className="underline underline-offset-4">İlanlara git</Link>.
            </EmptyState>
          ) : (
            <ul className="grid gap-4">
              {jobs.map(({ job: j, status }) => {
                const docs = docMap.get(j.id) ?? [];
                return (
                  <li key={j.id} className="grid gap-3 border border-line bg-surface p-4" data-testid="interest-job">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="grid min-w-0 gap-0.5">
                        <h3 className="text-base font-semibold">
                          <Link href={`/ilanlar/${encodeURIComponent(j.id)}`} className="underline-offset-4 hover:underline">{j.title}</Link>
                        </h3>
                        <p className="text-sm text-fg-muted">{[displayCompanyName(j.companyName), j.location].filter(Boolean).join(" · ")}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {status && <Badge variant="warn">{APP_STATUS_LABEL[status] ?? status}</Badge>}
                        <InterestButton type="job" id={j.id} on />
                      </div>
                    </div>
                    {docs.length === 0 ? (
                      <p className="text-sm text-fg-muted">Belge yok. <Link href={`/ilanlar/${encodeURIComponent(j.id)}#belgeler`} className="underline underline-offset-4">Başvuru belgelerini oluştur</Link>.</p>
                    ) : (
                      <MailPreview docs={docs} />
                    )}
                    <ApplyBox job={j} emails={j.companyId ? (emailMap.get(j.companyId) ?? []) : []} docs={docs} status={status} />
                  </li>
                );
              })}
            </ul>
          ))}
        {active === "firmalar" &&
          (companies.length === 0 ? (
            <EmptyState icon={<Star />} title="Henüz hedef firman yok.">
              Firma kartındaki <strong>Hedef firma</strong> düğmesiyle firmaları buraya ekle. <Link href="/firmalar" className="underline underline-offset-4">Firmalara git</Link>.
            </EmptyState>
          ) : (
            <ul className="grid gap-4">
              {companies.map(({ c }) => {
                const docs = coDocs.filter((d) => d.companyId === c.id);
                return (
                  <li key={c.id} className="grid gap-3 border border-line bg-surface p-4" data-testid="interest-company">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="grid gap-0.5">
                        <h3 className="text-base font-semibold">
                          <Link href={`/firmalar/${encodeURIComponent(c.id)}`} className="underline-offset-4 hover:underline">{companyLabel(c)}</Link>
                        </h3>
                      </div>
                      <InterestButton type="company" id={c.id} on />
                    </div>
                    <GeneralApplyBox company={c} emails={coEvidence.get(c.id)?.emails ?? []} careers={coEvidence.get(c.id)?.careers ?? []} docs={coGeneral.get(c.id) ?? []} />
                    {docs.length === 0 ? (
                      <p className="text-sm text-fg-muted">Bu firmanın ilanları için henüz belge oluşturmadın.</p>
                    ) : (
                      <ul className="grid gap-1 text-sm" aria-label="Belgeler">
                        {docs.map((d) => (
                          <li key={d.id}>
                            <a href={docHref(d.id)} download className="underline underline-offset-4">{d.kind === "cv_pdf" ? "CV (PDF)" : "CV (Word)"}</a>
                            <span className="text-fg-muted"> · {d.jobTitle ?? "silinmiş ilan"} · {ageTR(d.createdAt)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          ))}
      </div>
    </>
  );
}
