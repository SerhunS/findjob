import type { Metadata } from "next";
import { SearchX } from "lucide-react";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { InterestButton } from "@/components/interest-button";
import { ExternalLinkText, JobCard } from "@/components/job-card";
import { PageHeader } from "@/components/page-header";
import { db } from "@/db";
import { application, company, companyEvidence, job, vote } from "@/db/schema";
import { interestedIds } from "@/lib/interest";
import { requireSession } from "@/lib/session";

export const metadata: Metadata = { title: "Firma detayı" };

const KIND_LABEL: Record<string, string> = { website: "Web sitesi", email: "E-posta", phone: "Telefon", address: "Adres", linkedin: "LinkedIn", careers: "Kariyer sayfası" };

export default async function FirmaDetayPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user } = await requireSession();
  const [c] = await db.select().from(company).where(eq(company.id, id));
  if (!c) {
    return (
      <>
        <PageHeader no="02" section="FİRMALAR" lead="Firma" title="detayı" />
        <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6 sm:px-6 lg:px-8">
          <EmptyState icon={<SearchX />} title="Bu firma bulunamadı.">
            <Link href="/firmalar" className="underline underline-offset-4">Firmalara dön</Link>.
          </EmptyState>
        </div>
      </>
    );
  }
  const [evidence, jobs] = await Promise.all([
    db.select().from(companyEvidence).where(eq(companyEvidence.companyId, id)).orderBy(asc(companyEvidence.kind), asc(companyEvidence.value)),
    db
      .select({ job, myVote: vote.value, myApp: application.status })
      .from(job)
      .leftJoin(vote, and(eq(vote.targetType, "job"), eq(vote.targetId, job.id), eq(vote.userId, user.id)))
      .leftJoin(application, and(eq(application.jobId, job.id), eq(application.userId, user.id)))
      .where(and(eq(job.companyId, id), isNull(job.closedAt)))
      .orderBy(desc(sql`coalesce(${job.postedAt}, ${job.firstSeenAt})`)),
  ]);
  const [starredJobs, starredCo] = await Promise.all([interestedIds(user.id, "job", jobs.map((r) => r.job.id)), interestedIds(user.id, "company", [id])]);
  return (
    <>
      <PageHeader no="02" section="FİRMALAR" title={c.name} meta={[c.city, c.country, c.domain].filter(Boolean).join(" · ")} />
      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <InterestButton type="company" id={id} on={starredCo.has(id)} size="default" />
          <p className="text-sm text-fg-muted">Yıldızladığın firmalar İlgilendiklerim sayfasında toplanır.</p>
        </div>
        <section aria-labelledby="kanit" className="grid gap-2">
          <h2 id="kanit" className="caption-mono text-fg-muted">Bilgiler ve kanıtlar</h2>
          {c.website && (
            <p className="text-sm"><ExternalLinkText url={c.website}>{c.website}</ExternalLinkText></p>
          )}
          {evidence.length === 0 ? (
            <p className="text-sm text-fg-muted">Bu firma için henüz kanıt kaydı yok.</p>
          ) : (
            <ul className="grid gap-1 text-sm">
              {evidence.map((e) => (
                <li key={e.id} className="flex flex-wrap gap-x-2">
                  <span className="text-fg-muted">{KIND_LABEL[e.kind] ?? e.kind}:</span>
                  {e.kind === "website" || e.kind === "linkedin" || e.kind === "careers" ? <ExternalLinkText url={e.value}>{e.value}</ExternalLinkText> : <span>{e.value}</span>}
                  {e.verifiedAt && <span className="text-ok">doğrulandı</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section aria-labelledby="ilanlar" className="grid gap-3">
          <h2 id="ilanlar" className="caption-mono text-fg-muted">Açık ilanlar ({jobs.length})</h2>
          {jobs.length === 0 ? (
            <p className="text-sm text-fg-muted">Şu an açık ilanı yok.</p>
          ) : (
            <ul className="grid gap-3">
              {jobs.map((r) => (
                <JobCard key={r.job.id} job={r.job} myVote={r.myVote} myApp={r.myApp} interested={starredJobs.has(r.job.id)} />
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
