import type { Metadata } from "next";
import { Building2 } from "lucide-react";
import { and, asc, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { SubTabs } from "@/components/sub-tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { db } from "@/db";
import { company, job } from "@/db/schema";
import { voteCounts } from "@/components/verify/verify-panel";
import { InterestButton } from "@/components/interest-button";
import { interestedIds } from "@/lib/interest";
import { likePattern, PAGE_SIZE } from "@/lib/job-query";
import { requireSession } from "@/lib/session";
import { voteStatus, VOTE_STATUS_LABEL, type VoteStatus } from "@/lib/verify-parse";

export const metadata: Metadata = { title: "Firmalar" };

const BADGE: Record<VoteStatus, "ok" | "warn" | "muted"> = { verified: "ok", disputed: "warn", unverified: "muted" };
const SHOWN_JOBS = 3;

const TABS = [
  { key: "ilanli", label: "İlanı olanlar" },
  { key: "tumu", label: "Tümü" },
];

type SP = { sekme?: string; q?: string; yer?: string; sayfa?: string };

export default async function FirmalarPage({ searchParams }: { searchParams: Promise<SP> }) {
  const { user } = await requireSession();
  const sp = await searchParams;
  const active = TABS.some((t) => t.key === sp.sekme) ? sp.sekme! : "ilanli";
  const q = (sp.q ?? "").trim().slice(0, 100);
  const yer = (sp.yer ?? "").trim().slice(0, 60);
  const page = Math.max(1, Math.min(1000, Math.floor(Number(sp.sayfa)) || 1));

  const openJobs = sql<number>`count(${job.id})::int`;
  const where = and(
    q ? or(ilike(company.name, likePattern(q)), ilike(company.domain, likePattern(q))) : undefined,
    yer ? or(ilike(company.country, likePattern(yer)), ilike(company.city, likePattern(yer))) : undefined,
  );
  const grouped = db
    .select({ id: company.id, name: company.name, city: company.city, country: company.country, n: openJobs.as("n") })
    .from(company)
    .leftJoin(job, and(eq(job.companyId, company.id), isNull(job.closedAt)))
    .where(where)
    .groupBy(company.id)
    .having(active === "ilanli" ? sql`count(${job.id}) > 0` : undefined)
    .as("g");
  const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(grouped);
  const rows = await db
    .select()
    .from(grouped)
    .orderBy(desc(grouped.n), asc(grouped.name))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE);
  // Firmaya göre gruplu: her firmanın açık ilan başlıkları (ilk SHOWN_JOBS) firma kartının altında.
  const ids = rows.map((r) => r.id);
  const [counts, jobRows] = await Promise.all([
    voteCounts("company", ids),
    ids.length
      ? db.select({ id: job.id, title: job.title, companyId: job.companyId }).from(job).where(and(inArray(job.companyId, ids), isNull(job.closedAt))).orderBy(desc(sql`coalesce(${job.postedAt}, ${job.firstSeenAt})`))
      : Promise.resolve([]),
  ]);
  const jobsBy = Map.groupBy(jobRows, (j) => j.companyId!);
  const starred = await interestedIds(user.id, "company", rows.map((r) => r.id));
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const status = (id: string) => voteStatus(counts.get(id)?.ok ?? 0, counts.get(id)?.wrong ?? 0);
  const href = (p: number) => {
    const u = new URLSearchParams();
    if (active !== "ilanli") u.set("sekme", active);
    if (q) u.set("q", q);
    if (yer) u.set("yer", yer);
    if (p > 1) u.set("sayfa", String(p));
    return `/firmalar${u.size ? `?${u}` : ""}`;
  };

  return (
    <>
      <PageHeader no="02" section="FİRMALAR" lead="Hedef" title="firmalar" meta={`${total} firma`} />
      <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <SubTabs tabs={TABS} active={active} base="/firmalar" label="Firma listeleri" />
        <form method="get" action="/firmalar" role="search" className="grid gap-2 sm:grid-cols-[1fr_14rem_auto]">
          {active !== "ilanli" && <input type="hidden" name="sekme" value={active} />}
          <div className="grid gap-1.5">
            <label htmlFor="q" className="sr-only">Firma adı</label>
            <Input id="q" name="q" type="search" defaultValue={q} placeholder="Firma adı ara" />
          </div>
          <div className="grid gap-1.5">
            <label htmlFor="yer" className="sr-only">Ülke veya şehir</label>
            <Input id="yer" name="yer" defaultValue={yer} placeholder="Ülke / şehir" />
          </div>
          <Button type="submit">Ara</Button>
        </form>
        {rows.length === 0 ? (
          <EmptyState icon={<Building2 />} title={q || yer ? "Aramana uyan firma yok." : "Bu sekmede firma yok."}>
            {q || yer ? <Link href="/firmalar" className="underline underline-offset-4">Aramayı temizle</Link> : "Firma havuzu henüz dolmadı; ilk tarama sonrası görünür."}
          </EmptyState>
        ) : (
          <ul className="grid gap-3">
            {rows.map((c) => (
              <li key={c.id} className="grid gap-2 border border-line bg-surface p-4" data-testid="company-card">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="grid min-w-0 gap-0.5">
                    <h3 className="text-base font-semibold">
                      <Link href={`/firmalar/${encodeURIComponent(c.id)}`} className="underline-offset-4 hover:underline">{c.name}</Link>
                    </h3>
                    <p className="text-sm text-fg-muted">{[c.city, c.country].filter(Boolean).join(", ") || "Yer bilgisi yok"}</p>
                  </div>
                  <p className="flex flex-wrap gap-1.5">
                    <Badge variant={BADGE[status(c.id)]} data-testid="firma-dogrulama">{VOTE_STATUS_LABEL[status(c.id)]}</Badge>
                    <Badge variant={c.n > 0 ? "default" : "muted"}>{c.n} açık ilan</Badge>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={c.n > 0 ? "default" : "muted"}>{c.n} açık ilan</Badge>
                  <InterestButton type="company" id={c.id} on={starred.has(c.id)} />
                </div>
                {(jobsBy.get(c.id) ?? []).length > 0 && (
                  <ul className="grid gap-0.5 border-t border-line pt-2 text-sm" aria-label={`${c.name} açık ilanları`}>
                    {jobsBy.get(c.id)!.slice(0, SHOWN_JOBS).map((j) => (
                      <li key={j.id}><Link href={`/ilanlar/${encodeURIComponent(j.id)}`} className="underline-offset-4 hover:underline">{j.title}</Link></li>
                    ))}
                    {jobsBy.get(c.id)!.length > SHOWN_JOBS && <li className="text-fg-muted">+{jobsBy.get(c.id)!.length - SHOWN_JOBS} ilan daha</li>}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
        {pages > 1 && (
          <nav aria-label="Sayfalar" className="flex items-center justify-between text-sm">
            {page > 1 ? <Link href={href(page - 1)} rel="prev" className="inline-flex min-h-11 items-center underline underline-offset-4">Önceki</Link> : <span />}
            <span className="caption-mono text-fg-muted">{page} / {pages}</span>
            {page < pages ? <Link href={href(page + 1)} rel="next" className="inline-flex min-h-11 items-center underline underline-offset-4">Sonraki</Link> : <span />}
          </nav>
        )}
      </div>
    </>
  );
}
