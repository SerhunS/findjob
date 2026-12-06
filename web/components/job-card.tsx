import { Building2, ExternalLink, MapPin } from "lucide-react";
import Link from "next/link";
import { unhideJob } from "@/app/(app)/ilanlar/actions";
import { GenerateDocsButton } from "@/components/generate-docs-button";
import { InterestButton } from "@/components/interest-button";
import { JobMenu } from "@/components/job-menu";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Job } from "@/db/schema";
import { displayCompanyName } from "@/lib/company-name";
import { shortLocation } from "@/lib/location-text";
import { fmtScore, type Score } from "@/lib/score";
import { ageTR, dateTR, isNewJob } from "@/lib/utils";
import { ALL_ENGINEERING_LABEL, FIELDS, SENIORITY, UNKNOWN_SENIORITY_LABEL } from "@/lib/taxonomy";

export const seniorityLabel = (id: string) => SENIORITY.find((s) => s.id === id)?.label ?? UNKNOWN_SENIORITY_LABEL;
export const fieldLabel = (id: string) => (id === "all_engineering" ? ALL_ENGINEERING_LABEL : (FIELDS.find((f) => f.id === id)?.label ?? id));
export const APP_STATUS_LABEL: Record<string, string> = { prepared: "Hazırlanıyor", applied: "Başvuruldu", interview: "Yanıt geldi: mülakat", rejected: "Yanıt geldi: ret", offer: "Yanıt geldi: teklif" };

/** Kompakt ilan kartı. `actions`: oturumdaki kullanıcı için yıldız, doğrula, belge oluştur ve "…" menüsü. */
export function JobCard({ job, myVote, myApp, interested = false, actions = true, score, sources = 1 }: { job: Job; myVote?: string | null; myApp?: string | null; interested?: boolean; actions?: boolean; score?: Score | null; sources?: number }) {
  const when = job.postedAt ?? job.firstSeenAt;
  const hidden = myVote === "not_for_me";
  return (
    <li className="grid gap-2 border border-line bg-surface p-4 sm:grid-cols-[1fr_auto] sm:items-center" data-testid="job-card">
      <div className="grid min-w-0 gap-1.5">
        <h3 className="text-base font-semibold leading-snug">
          <Link href={`/ilanlar/${encodeURIComponent(job.id)}`} className="underline-offset-4 hover:underline focus-visible:underline">
            {job.title}
          </Link>
        </h3>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-muted">
          {job.companyName && (
            <span className="inline-flex items-center gap-1">
              <Building2 className="size-3.5" aria-hidden="true" />
              {job.companyId ? (
                <Link href={`/firmalar/${encodeURIComponent(job.companyId)}`} className="underline-offset-4 hover:underline">
                  {displayCompanyName(job.companyName)}
                </Link>
              ) : (
                displayCompanyName(job.companyName)
              )}
            </span>
          )}
          {job.location && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3.5" aria-hidden="true" />
              <span title={job.location}>{shortLocation(job.location)}</span>
            </span>
          )}
          <span>{job.source.split(":")[0]}</span>
          {sources > 1 && <span data-testid="job-sources">{sources} kaynakta</span>}
          <time dateTime={when.toISOString()} title={dateTR(when)}>{ageTR(when)}</time>
        </p>
        <p className="flex flex-wrap gap-1.5">
          {score && (
            <Badge variant={score.score >= 8 ? "ok" : "default"} className="tabular-nums" data-testid="job-score" title="Profiline uygunluk puanı">
              {fmtScore(score.score)}/10
            </Badge>
          )}
          {isNewJob(job.firstSeenAt) && <Badge>Yeni</Badge>}
          {job.remote && <Badge variant="ok">Uzaktan</Badge>}
          <Badge variant={job.seniority === "unknown" ? "muted" : "default"}>{seniorityLabel(job.seniority)}</Badge>
          {job.fields.map((f) => (
            <Badge key={f} variant="muted">
              {fieldLabel(f)}
            </Badge>
          ))}
          {myApp && <Badge variant="warn">{APP_STATUS_LABEL[myApp] ?? myApp}</Badge>}
          {job.closedAt && <Badge variant="bad">İlan kapandı</Badge>}
        </p>
        {score && score.reasons.length > 0 && (
          <p className="text-xs text-fg-muted" data-testid="job-reasons">
            {score.reasons.join(" · ")}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-start gap-2 sm:justify-end">
          {hidden ? (
            <form action={unhideJob.bind(null, job.id)}>
              <Button type="submit" variant="outline" size="sm">Geri al</Button>
            </form>
          ) : (
            <>
              <InterestButton type="job" id={job.id} on={interested} />
              <Button asChild variant="outline" size="sm">
                <Link href={`/ilanlar/${encodeURIComponent(job.id)}#dogrula`}>Doğrula</Link>
              </Button>
              <GenerateDocsButton jobId={job.id} />
              {!myApp && <JobMenu jobId={job.id} />}
            </>
          )}
        </div>
      )}
    </li>
  );
}

export function ExternalLinkText({ url, children }: { url: string; children: React.ReactNode }) {
  // Yalnızca http(s); "javascript:" gibi şemalar bağlantı olmaz.
  if (!/^https?:\/\//i.test(url)) return <span>{children}</span>;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline underline-offset-4">
      {children}
      <ExternalLink className="size-3.5" aria-hidden="true" />
    </a>
  );
}
