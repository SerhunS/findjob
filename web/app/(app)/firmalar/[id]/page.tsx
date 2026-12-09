import type { Metadata } from "next";
import { SearchX } from "lucide-react";
import { and, desc, eq, isNotNull, isNull, or, sql } from "drizzle-orm";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { GeneralApplyBox } from "@/components/general-apply";
import { InterestButton } from "@/components/interest-button";
import { ExternalLinkText, JobCard } from "@/components/job-card";
import { PageHeader } from "@/components/page-header";
import { db } from "@/db";
import { application, company, job, userJobScore, vote } from "@/db/schema";
import { VerifyPanel, voteCounts } from "@/components/verify/verify-panel";
import { companyLabel } from "@/lib/company-name";
import { clusterCounts, clusterRep, getProfileDefaults, inProfession } from "@/lib/job-query";
import { getScoreProfile } from "@/lib/score-data";
import { ensureFresh } from "@/lib/score-store";
import { firmFromScored, fmtScore, scoreFirmWithoutJobs, type MatchResult } from "@/lib/score";
import { voteStatus } from "@/lib/verify-parse";
import { evidenceByCompany, generalDocsByCompany } from "@/lib/documents";
import { interestedIds } from "@/lib/interest";
import { isAdmin, requireSession } from "@/lib/session";
import { DEFAULT_PROFESSION } from "@/lib/taxonomy";

export const metadata: Metadata = { title: "Firma detayı" };

export default async function FirmaDetayPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ dogrulama?: string }> }) {
  const { id } = await params;
  const { dogrulama } = await searchParams;
  const session = await requireSession();
  const { user } = session;
  const [c] = await db.select().from(company).where(eq(company.id, id));
  if (!c) {
    return (
      <>
        <PageHeader no="02" section="FİRMALAR" lead="Firma" title="detayı" />
        <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6 sm:px-6 lg:px-8">
          <EmptyState icon={<SearchX />} title="Bu firma bulunamadı.">
            <Link href="/firmalar" className="link">Firmalara dön</Link>.
          </EmptyState>
        </div>
      </>
    );
  }
  const defaults = await getProfileDefaults(user.id);
  const [[evidence], gdocs, jobs] = await Promise.all([
    evidenceByCompany([id]).then((m) => [m.get(id) ?? { emails: [], careers: [] }]),
    generalDocsByCompany(user.id, [id]),
    db
      .select({ job, myVote: vote.value, myApp: application.status })
      .from(job)
      .leftJoin(vote, and(eq(vote.targetType, "job"), eq(vote.targetId, job.id), eq(vote.userId, user.id)))
      .leftJoin(application, and(eq(application.jobId, job.id), eq(application.userId, user.id)))
      // Meslek dışı ilanlar listelenmez (kullanıcının başvurduğu ilan hariç).
      .where(and(eq(job.companyId, id), isNull(job.closedAt), clusterRep(), defaults ? or(inProfession(defaults.profession ?? DEFAULT_PROFESSION), isNotNull(application.id)) : undefined))
      .orderBy(desc(sql`coalesce(${job.postedAt}, ${job.firstSeenAt})`)),
  ]);
  const counts = await clusterCounts(jobs.map((r) => r.job.clusterId));
  const [starredJobs, starredCo] = await Promise.all([interestedIds(user.id, "job", jobs.map((r) => r.job.id)), interestedIds(user.id, "company", [id])]);
  const hasScores = await ensureFresh(user.id);
  const [stored, votes] = await Promise.all([
    hasScores
      ? db.select({ id: userJobScore.jobId, r: userJobScore.result }).from(userJobScore).innerJoin(job, eq(job.id, userJobScore.jobId)).where(and(eq(userJobScore.userId, user.id), eq(job.companyId, id))).orderBy(sql`coalesce(${userJobScore.score}, -1) desc`, desc(sql`coalesce(${job.postedAt}, ${job.firstSeenAt})`), job.id)
      : null,
    voteCounts("company", [id]),
  ]);
  // Liste sayfasıyla aynı puan: profil süzgecinden geçen ilanlar ortak BM25 kümesinde puanlanır; geçen ilan yoksa ilansız (ad) puanı.
  const verified = voteStatus(votes.get(id)?.ok ?? 0, votes.get(id)?.wrong ?? 0) === "verified";
  const mine = (stored ?? []).map((x) => ({ id: x.id, r: x.r as MatchResult | null }));
  const sp = stored && !mine.length ? await getScoreProfile(user.id) : null;
  const fs = !stored ? null : mine.length ? firmFromScored(mine, mine.map((x) => x.r), verified) : sp ? scoreFirmWithoutJobs(sp, { verified, name: c.name }) : null;
  return (
    <>
      <PageHeader no="02" section="FİRMALAR" dot title={companyLabel(c)} meta={c.domain ?? undefined} />
      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <InterestButton type="company" id={id} on={starredCo.has(id)} size="default" />
          <p className="text-sm text-fg-muted">Hedef firmaların İlgilendiklerim sayfasında toplanır.</p>
        </div>
        <p className="text-sm text-fg-muted" data-testid="firma-resmi-ad">Resmî ad: {c.name}</p>
        {fs && <p className="text-sm" data-testid="firma-puan-satiri"><strong>Uygunluk {fmtScore(fs.score)}/10</strong>{fs.reasons.length > 0 && <span className="text-fg-muted"> · {fs.reasons.join(" · ")}</span>}</p>}
        {dogrulama === "hata" && <p role="alert" className="border-l-2 border-warn pl-3 text-sm">Firma kaydedildi ama otomatik doğrulama tamamlanamadı. Aşağıdan yeniden dene.</p>}
        {c.website && (
          <p className="text-sm"><ExternalLinkText url={c.website}>{c.website}</ExternalLinkText></p>
        )}
        <GeneralApplyBox company={c} emails={evidence.emails} careers={evidence.careers} docs={gdocs.get(id) ?? []} />
        <VerifyPanel type="company" id={c.id} companyId={c.id} userId={user.id} admin={isAdmin(session)} verifiedAt={c.verifiedAt} />
        <section aria-labelledby="ilanlar" className="grid gap-3">
          <h2 id="ilanlar" className="caption-mono text-fg-muted">Açık ilanlar ({jobs.length})</h2>
          {jobs.length === 0 ? (
            <p className="text-sm text-fg-muted">Şu an açık ilanı yok.</p>
          ) : (
            <ul className="grid gap-3">
              {jobs.map((r) => (
                <JobCard key={r.job.id} job={r.job} myVote={r.myVote} myApp={r.myApp} interested={starredJobs.has(r.job.id)} sources={counts.get(r.job.clusterId ?? "") ?? 1} />
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
