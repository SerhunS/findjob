import type { Metadata } from "next";
import { Building2 } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { PlaceFilter } from "@/components/place-filter";
import { PageHeader } from "@/components/page-header";
import { SubTabs } from "@/components/sub-tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CompanyAddForm } from "@/components/company-add-form";
import { InterestButton } from "@/components/interest-button";
import { interestedIds } from "@/lib/interest";
import { placeByCode } from "@/lib/places";
import { ReqItem } from "@/components/req-list";
import { fmtPct } from "@/lib/score";
import { searchFirms } from "@/lib/firm-query";
import { requireSession } from "@/lib/session";
import { VOTE_STATUS_LABEL, type VoteStatus } from "@/lib/verify-parse";

export const metadata: Metadata = { title: "Firmalar" };

const BADGE: Record<VoteStatus, "ok" | "warn" | "muted"> = { verified: "ok", disputed: "warn", unverified: "muted" };
const SHOWN_JOBS = 3;

const TABS = [
  { key: "ilanli", label: "İlanı olanlar" },
  { key: "tumu", label: "Tümü" },
];

type SP = { sekme?: string; q?: string; sayfa?: string; yer?: string | string[] };

export default async function FirmalarPage({ searchParams }: { searchParams: Promise<SP> }) {
  const { user } = await requireSession();
  const sp = await searchParams;
  const active = TABS.some((t) => t.key === sp.sekme) ? sp.sekme! : "ilanli";
  const q = (sp.q ?? "").trim().slice(0, 100);
  const page = Math.max(1, Math.min(1000, Math.floor(Number(sp.sayfa)) || 1));

  const places = [...new Set([sp.yer ?? []].flat().filter((c) => placeByCode(c)))].slice(0, 10);
  const { rows, total, pages } = await searchFirms({ active: active as "ilanli" | "tumu", q, places, page }, user.id);
  const starred = await interestedIds(user.id, "company", rows.map((r) => r.id));
  const href = (p: number) => {
    const u = new URLSearchParams();
    if (active !== "ilanli") u.set("sekme", active);
    if (q) u.set("q", q);
    places.forEach((c) => u.append("yer", c));
    if (p > 1) u.set("sayfa", String(p));
    return `/firmalar${u.size ? `?${u}` : ""}`;
  };

  return (
    <>
      <PageHeader no="02" section="FİRMALAR" lead="Hedef" title="firmalar" meta={`${total} firma`} />
      <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <SubTabs tabs={TABS} active={active} base="/firmalar" label="Firma listeleri" />
        <CompanyAddForm />
        <form method="get" action="/firmalar" role="search" className="grid gap-3" key={places.join()}>
          {active !== "ilanli" && <input type="hidden" name="sekme" value={active} />}
          <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
            <div className="grid gap-1.5">
              <label htmlFor="q" className="sr-only">Firma adı</label>
              <Input id="q" name="q" type="search" defaultValue={q} placeholder="Firma adı ara" />
            </div>
            <Button type="submit">Ara</Button>
          </div>
          <PlaceFilter id="yer" name="yer" label="Ülke / şehir (firmanın ilanı olan yer)" defaultCodes={places} placeholder="Ör. Türkiye, İzmir" />
        </form>
        {rows.length === 0 ? (
          <EmptyState icon={<Building2 />} title={q || places.length ? "Aramana uyan firma yok." : "Bu sekmede firma yok."}>
            {q || places.length ? <Link href="/firmalar" className="link">Aramayı temizle</Link> : "Firma havuzu henüz dolmadı; ilk tarama sonrası görünür."}
          </EmptyState>
        ) : (
          <ul className="grid gap-3">
            {rows.map((c) => (
              <li key={c.id} className="grid gap-2 border border-line bg-surface p-4" data-testid="company-card">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="grid min-w-0 gap-0.5">
                    <h3 className="flex items-center gap-2 text-base font-semibold">
                      <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-accent" />
                      <Link href={`/firmalar/${encodeURIComponent(c.id)}`} className="text-accent-text underline-offset-4 hover:underline">{c.label}</Link>
                    </h3>
                    {c.fs && c.fs.reasons.length > 0 && <p className="text-xs text-fg-muted">{c.fs.reasons.join(" · ")}</p>}
                    {c.dokum && (c.dokum.lines.length > 0 || c.dokum.sector) && (
                      <details className="text-xs" data-testid="firma-dokum">
                        <summary className="cursor-pointer text-fg-muted">Puan dökümü</summary>
                        <div className="mt-1 grid gap-1">
                          {c.dokum.sector && <p><strong>Sektör:</strong> {c.dokum.sector}</p>}
                          {c.dokum.lines.length > 0 && (
                            <>
                              <p className="text-fg-muted">En uygun ilan: {c.dokum.jobTitle}</p>
                              <ul className="grid gap-0.5">{c.dokum.lines.map((l) => <ReqItem key={`${l.kind}|${l.text}`} line={l} />)}</ul>
                            </>
                          )}
                        </div>
                      </details>
                    )}
                  </div>
                  <p className="flex flex-wrap gap-1.5">
                    {c.fs && (
                      <Badge variant={c.fs.score >= 80 ? "ok" : "default"} className="tabular-nums" data-testid="firma-puan" title="Profiline uygunluk puanı">
                        {fmtPct(c.fs.score)}
                      </Badge>
                    )}
                    <Badge variant={BADGE[c.status]} data-testid="firma-dogrulama">{VOTE_STATUS_LABEL[c.status]}</Badge>
                    <Badge variant={c.n > 0 ? "default" : "muted"}>{c.n} açık ilan</Badge>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <InterestButton type="company" id={c.id} on={starred.has(c.id)} />
                </div>
                {c.shownJobs.length > 0 && (
                  <ul className="grid gap-0.5 border-t border-line pt-2 text-sm" aria-label={`${c.label} açık ilanları`}>
                    {c.shownJobs.slice(0, SHOWN_JOBS).map((j, i) => (
                      <li key={j.id}>
                        {i === 0 && c.fs && <span className="text-fg-muted">En uygun: </span>}
                        <Link href={`/ilanlar/${encodeURIComponent(j.id)}`} className="underline-offset-4 hover:underline">{j.title}</Link>
                      </li>
                    ))}
                    {c.shownJobs.length > SHOWN_JOBS && <li className="text-fg-muted">+{c.shownJobs.length - SHOWN_JOBS} ilan daha</li>}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
        {pages > 1 && (
          <nav aria-label="Sayfalar" className="flex items-center justify-between text-sm">
            {page > 1 ? <Link href={href(page - 1)} rel="prev" className="link inline-flex min-h-11 items-center">Önceki</Link> : <span />}
            <span className="caption-mono text-fg-muted">{page} / {pages}</span>
            {page < pages ? <Link href={href(page + 1)} rel="next" className="link inline-flex min-h-11 items-center">Sonraki</Link> : <span />}
          </nav>
        )}
      </div>
    </>
  );
}
