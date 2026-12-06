import type { Metadata } from "next";
import { SearchX } from "lucide-react";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import Link from "next/link";
import { hideJob, unhideJob } from "../actions";
import { EmptyState } from "@/components/empty-state";
import { ApplyBox, MailPreview } from "@/components/apply-docs";
import { GenerateDocsButton } from "@/components/generate-docs-button";
import { InterestButton } from "@/components/interest-button";
import { APP_STATUS_LABEL, ExternalLinkText, fieldLabel, seniorityLabel } from "@/components/job-card";
import { sourceLabel } from "@/lib/source-label";
import { CompanyLine } from "@/components/company-line";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { db } from "@/db";
import { application, fact, job, profile, vote } from "@/db/schema";
import { VerifyPanel } from "@/components/verify/verify-panel";
import { displayCompanyName } from "@/lib/company-name";
import { docsByJob, emailsByCompany } from "@/lib/documents";
import { JobCvDialog } from "@/components/job-cv-dialog";
import { MatchReportPanel } from "@/components/match-report";
import { aiAvailable } from "@/lib/ai";
import { interestedIds } from "@/lib/interest";
import { ensureDescription } from "@/lib/job-detail";
import { shortLocation } from "@/lib/location-text";
import { getMatchReport } from "@/lib/score-data";
import { isAdmin, requireSession } from "@/lib/session";
import { dateTR } from "@/lib/utils";

// Kanıt seçeneği etiketi: "İş: Şirket (Pozisyon)" / "Proje: Ad".
const evidenceLabel = (f: { kind: string; data: unknown }) => {
  const d = (f.data ?? {}) as Record<string, string>;
  return f.kind === "project" ? `Proje: ${d.name}` : `İş: ${d.company} (${d.title})`;
};

export const metadata: Metadata = { title: "İlan detayı" };

export default async function IlanDetayPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireSession();
  const { user } = session;
  await ensureDescription(id);
  const [row] = await db.select().from(job).where(eq(job.id, id));
  if (!row) {
    return (
      <>
        <PageHeader no="01" section="İLANLAR" lead="İlan" title="detayı" />
        <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6 sm:px-6 lg:px-8">
          <EmptyState icon={<SearchX />} title="Bu ilan bulunamadı.">
            İlan kaldırılmış olabilir. <Link href="/ilanlar" className="link">İlanlara dön</Link>.
          </EmptyState>
        </div>
      </>
    );
  }
  const [[v], [a], docMap, emailMap, star, report, facts, [prof]] = await Promise.all([
    db.select({ value: vote.value }).from(vote).where(and(eq(vote.userId, user.id), eq(vote.targetType, "job"), eq(vote.targetId, id))),
    db.select({ status: application.status }).from(application).where(and(eq(application.userId, user.id), eq(application.jobId, id))),
    docsByJob(user.id, [id]),
    emailsByCompany(row.companyId ? [row.companyId] : []),
    interestedIds(user.id, "job", [id]),
    getMatchReport(user.id, id),
    db.select({ id: fact.id, kind: fact.kind, data: fact.data }).from(fact).where(and(eq(fact.userId, user.id), inArray(fact.kind, ["experience", "project"]))).orderBy(asc(fact.sort), asc(fact.createdAt)),
    db.select({ aiConsent: profile.aiConsent }).from(profile).where(eq(profile.userId, user.id)),
  ]);
  // Aynı ilanın diğer kaynaklardaki kopyaları (küme); kendisi de listede.
  const sources = row.clusterId
    ? await db.select({ id: job.id, source: job.source, url: job.url }).from(job).where(and(eq(job.clusterId, row.clusterId), isNull(job.closedAt))).orderBy(desc(sql`coalesce(${job.postedAt}, ${job.firstSeenAt})`))
    : [];
  const docs = docMap.get(id) ?? [];
  const company = displayCompanyName(row.companyName);
  const hidden = v?.value === "not_for_me";
  const when = row.postedAt ?? row.firstSeenAt;
  return (
    <>
      <PageHeader large title={row.title} sub={row.companyName ? <CompanyLine name={company} id={row.companyId} /> : undefined} meta={[shortLocation(row.location), dateTR(when)].filter(Boolean).join(" · ")} />
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:px-8">
        <div className="grid min-w-0 gap-6">
        <p className="flex flex-wrap gap-1.5">
          {row.remote && <Badge variant="ok">Uzaktan</Badge>}
          <Badge variant={row.seniority === "unknown" ? "muted" : "default"}>{seniorityLabel(row.seniority)}</Badge>
          {row.fields.map((f) => (
            <Badge key={f} variant="muted">{fieldLabel(f)}</Badge>
          ))}
          {a && <Badge variant="warn">{APP_STATUS_LABEL[a.status] ?? a.status}</Badge>}
          {row.closedAt && <Badge variant="bad">Kapandı</Badge>}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button asChild>
            <a href={/^https?:\/\//i.test(row.url) ? row.url : undefined} target="_blank" rel="noopener noreferrer">İlana git (yeni sekme)</a>
          </Button>
          <InterestButton type="job" id={row.id} on={star.has(id)} size="default" />
          {!a && !hidden && (
            <form action={hideJob.bind(null, row.id)}>
              <Button type="submit" variant="outline">Bana uygun değil</Button>
            </form>
          )}
          {hidden && (
            <form action={unhideJob.bind(null, row.id)}>
              <Button type="submit" variant="outline">Gizlemeyi geri al</Button>
            </form>
          )}
        </div>
        <section id="belgeler" aria-labelledby="belgeler-b" className="grid scroll-mt-20 gap-3">
          <h2 id="belgeler-b" className="caption-mono text-fg-muted">Başvuru belgeleri</h2>
          {docs.length === 0 && <p className="text-sm text-fg-muted">CV (PDF ve Word) ve kısa bir başvuru maili, yalnızca profilindeki gerçeklerden hazırlanır.</p>}
          <MailPreview docs={docs} />
          <div><GenerateDocsButton jobId={row.id} again={docs.length > 0} /></div>
          <ApplyBox job={row} emails={row.companyId ? (emailMap.get(row.companyId) ?? []) : []} docs={docs} status={a?.status ?? null} />
        </section>
        <dl className="grid gap-1 text-sm text-fg-muted">
          {sources.length > 1 ? (
            <div className="flex flex-wrap gap-2" data-testid="job-sources-list">
              <dt>{sources.length} kaynakta:</dt>
              {sources.map((s) => (
                <dd key={s.id}><ExternalLinkText url={s.url}>{sourceLabel(s.source)}</ExternalLinkText></dd>
              ))}
            </div>
          ) : (
            <div className="flex gap-2">
              <dt>Kaynak:</dt>
              <dd><ExternalLinkText url={row.url}>{sourceLabel(row.source)}</ExternalLinkText></dd>
            </div>
          )}
        </dl>
        <section aria-labelledby="aciklama" className="grid gap-2">
          <h2 id="aciklama" className="caption-mono text-fg-muted">Açıklama</h2>
          {row.description ? <p className="max-w-prose whitespace-pre-line break-words text-sm leading-relaxed">{row.description}</p> : <p className="text-sm text-fg-muted">Bu ilanın açıklaması yok; ayrıntı için özgün ilana bak.</p>}
        </section>
        <VerifyPanel type="job" id={row.id} companyId={row.companyId} userId={user.id} admin={isAdmin(session)} verifiedAt={row.verifiedAt} job={row} />
        </div>
        {report && (
          <MatchReportPanel report={report}>
            {report.result && (
              <JobCvDialog
                jobId={row.id}
                missing={[...report.result.missing.required.map((name) => ({ name, required: true })), ...report.result.missing.preferred.map((name) => ({ name, required: false }))]}
                evidence={facts.map((f) => ({ id: f.id, label: evidenceLabel(f) }))}
                ai={{ available: aiAvailable(), consent: !!prof?.aiConsent }}
              />
            )}
          </MatchReportPanel>
        )}
      </div>
    </>
  );
}
