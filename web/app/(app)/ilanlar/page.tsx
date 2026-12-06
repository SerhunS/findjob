import type { Metadata } from "next";
import { Briefcase, X } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { JobCard, fieldLabel, seniorityLabel } from "@/components/job-card";
import { PlaceFilter } from "@/components/place-filter";
import { PageHeader } from "@/components/page-header";
import { SubTabs } from "@/components/sub-tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { interestedIds } from "@/lib/interest";
import { DAY_OPTIONS, getProfileDefaults, jobHref, jobSources, parseJobParams, searchJobs, type JobFilters } from "@/lib/job-query";
import { codeLabel } from "@/lib/places";
import { requireSession } from "@/lib/session";
import { ALL_ENGINEERING, ALL_ENGINEERING_LABEL, FIELDS, SENIORITY, UNKNOWN_SENIORITY_LABEL } from "@/lib/taxonomy";

export const metadata: Metadata = { title: "İlanlar" };

const TABS = [
  { key: "yeni", label: "Yeni" },
  { key: "tumu", label: "Tümü" },
  { key: "basvurulan", label: "Başvurduklarım" },
  { key: "gizlenen", label: "İlgilenmediklerim" },
];

const EMPTY: Record<string, string> = {
  yeni: "Yeni ilan kalmadı. Hepsine baktın.",
  tumu: "Bu süzgeçlerle ilan bulunamadı.",
  basvurulan: "Başvurduğun ilan yok.",
  gizlenen: "İlgilenmediğin ilan yok.",
};

const selectCls = "h-11 w-full rounded-sm border border-control bg-surface px-3 text-base text-fg";

function chips(f: JobFilters) {
  const out: { label: string; href: string }[] = [];
  if (f.q) out.push({ label: `“${f.q}”`, href: jobHref(f, { q: "", page: 1 }) });
  if (f.unknown) out.push({ label: UNKNOWN_SENIORITY_LABEL, href: jobHref(f, { unknown: false, page: 1 }) });
  for (const s of f.seniority) out.push({ label: seniorityLabel(s), href: jobHref(f, { seniority: f.seniority.filter((x) => x !== s), page: 1 }) });
  for (const x of f.fields) out.push({ label: x === ALL_ENGINEERING ? ALL_ENGINEERING_LABEL : fieldLabel(x), href: jobHref(f, { fields: f.fields.filter((y) => y !== x), page: 1 }) });
  if (f.remote) out.push({ label: f.remote === "1" ? "Yalnızca uzaktan" : "Uzaktan hariç", href: jobHref(f, { remote: "", page: 1 }) });
  for (const c of f.places) out.push({ label: codeLabel(c) ?? c, href: jobHref(f, { places: f.places.filter((x) => x !== c), page: 1 }) });
  if (f.allTurkey) out.push({ label: "Türkiye geneli", href: jobHref(f, { allTurkey: false, page: 1 }) });
  if (f.remoteToo) out.push({ label: "Uzaktan ilanlar", href: jobHref(f, { remoteToo: false, page: 1 }) });
  if (f.source) out.push({ label: f.source, href: jobHref(f, { source: "", page: 1 }) });
  if (f.days) out.push({ label: `Son ${f.days} gün`, href: jobHref(f, { days: null, page: 1 }) });
  return out;
}

export default async function IlanlarPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { user } = await requireSession();
  const sp = await searchParams;
  const defaults = await getProfileDefaults(user.id);
  const f = parseJobParams(sp, defaults);
  const [{ rows, total, pages }, sources] = await Promise.all([searchJobs(f, user.id), jobSources()]);
  const starred = await interestedIds(user.id, "job", rows.map((r) => r.job.id));
  const active = chips(f);
  const checks = (name: string, items: { id: string; label: string }[], on: string[]) =>
    items.map((i) => (
      <label key={i.id} className="inline-flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" name={name} value={i.id} defaultChecked={on.includes(i.id)} className="size-4 accent-[var(--primary)]" />
        {i.label}
      </label>
    ));

  return (
    <>
      <PageHeader no="01" section="İLANLAR" lead="Sana uygun" title="ilanlar" meta={`${total} ilan`} />
      <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <SubTabs tabs={TABS} active={f.tab} base="/ilanlar" label="İlan listeleri" />
        {!defaults && (
          <p className="text-sm text-fg-muted">
            Tüm ilanlar gösteriliyor. <Link href="/baslangic" className="underline underline-offset-4">Profilini tamamla</Link>, sana uygun olanlar öne çıksın.
          </p>
        )}
        <form method="get" action="/ilanlar" role="search" className="grid gap-4" key={JSON.stringify(f)}>
          <input type="hidden" name="f" value="1" />
          {f.tab !== "yeni" && <input type="hidden" name="sekme" value={f.tab} />}
          <div className="flex gap-2">
            <div className="grid flex-1 gap-1.5">
              <label htmlFor="q" className="sr-only">İlan, firma veya yer ara</label>
              <Input id="q" name="q" type="search" defaultValue={f.q} placeholder="İlan, firma veya yer ara" />
            </div>
            <Button type="submit">Ara</Button>
          </div>
          <p className="text-sm"><Link href="/ilanlar/ekle" className="underline underline-offset-4">LinkedIn ilanı ekle</Link></p>
          <details className="border border-line bg-surface p-4" open={sp.f === "1" && !f.q}>
            <summary className="min-h-11 cursor-pointer text-sm font-medium leading-[2.75rem]">Filtreler</summary>
            <div className="grid gap-4 pt-2">
              <fieldset className="flex flex-wrap gap-x-4">
                <legend className="caption-mono mb-1 text-fg-muted">Seviye</legend>
                {checks("seviye", SENIORITY.map((s) => ({ id: s.id, label: s.label })), f.seniority)}
                <label className="inline-flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" name="belirsiz" value="1" defaultChecked={f.unknown} className="size-4 accent-[var(--primary)]" />
                  Seviyesi belirsiz ilanları da göster
                </label>
              </fieldset>
              <fieldset className="flex flex-wrap gap-x-4">
                <legend className="caption-mono mb-1 text-fg-muted">Alan</legend>
                {checks("alan", [...FIELDS.map((x) => ({ id: x.id, label: x.label })), { id: ALL_ENGINEERING, label: ALL_ENGINEERING_LABEL }], f.fields)}
              </fieldset>
              <div className="grid gap-2">
                <PlaceFilter id="yer" name="yer" label="Ülke / şehir" defaultCodes={f.places} placeholder="Ör. İzmir" />
                <div className="flex flex-wrap gap-x-4">
                  <label className="inline-flex min-h-11 items-center gap-2 text-sm">
                    <input type="checkbox" name="tg" value="1" defaultChecked={f.allTurkey} className="size-4 accent-[var(--primary)]" />
                    Türkiye geneli ilanlar da gelsin
                  </label>
                  <label className="inline-flex min-h-11 items-center gap-2 text-sm">
                    <input type="checkbox" name="uz" value="1" defaultChecked={f.remoteToo} className="size-4 accent-[var(--primary)]" />
                    Uzaktan ilanlar da gelsin
                  </label>
                  <label className="inline-flex min-h-11 items-center gap-2 text-sm">
                    <input type="checkbox" name="tr" value="1" defaultChecked={f.hideNoTr} className="size-4 accent-[var(--primary)]" />
                    Türkiye&apos;den başvurulamayan uzaktan ilanları gizle
                  </label>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="grid gap-1.5">
                  <label htmlFor="uzaktan" className="text-sm">Çalışma şekli</label>
                  <select id="uzaktan" name="uzaktan" defaultValue={f.remote} className={selectCls}>
                    <option value="">Hepsi</option>
                    <option value="1">Yalnızca uzaktan</option>
                    <option value="0">Uzaktan hariç</option>
                  </select>
                </div>
                <div className="grid gap-1.5">
                  <label htmlFor="kaynak" className="text-sm">Kaynak</label>
                  <select id="kaynak" name="kaynak" defaultValue={f.source} className={selectCls}>
                    <option value="">Hepsi</option>
                    {sources.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div className="grid gap-1.5">
                  <label htmlFor="gun" className="text-sm">Yayın tarihi</label>
                  <select id="gun" name="gun" defaultValue={f.days ?? ""} className={selectCls}>
                    <option value="">Hepsi</option>
                    {DAY_OPTIONS.map((d) => (
                      <option key={d} value={d}>Son {d} gün</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <Button type="submit" variant="outline">Filtrele</Button>
              </div>
            </div>
          </details>
        </form>

        {active.length > 0 && (
          <ul aria-label="Etkin filtreler" className="flex flex-wrap gap-2">
            {active.map((c) => (
              <li key={c.label}>
                <Link href={c.href} className="inline-flex min-h-9 items-center gap-1.5 rounded-sm border border-line-strong px-2.5 text-sm hover:bg-surface-2" aria-label={`${c.label} filtresini kaldır`}>
                  {c.label}
                  <X className="size-3.5" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}

        {defaults && (f.tab === "yeni" || f.tab === "tumu") && (
          <p className="flex flex-wrap items-center gap-x-1 text-sm" data-testid="siralama">
            <span className="text-fg-muted">Sırala:</span>
            {([["puan", "Uygunluk"], ["yeni", "En yeni"]] as const).map(([k, label]) => (
              <Link key={k} href={jobHref(f, { sort: k, page: 1 })} aria-current={f.sort === k ? "true" : undefined} className={`inline-flex min-h-11 items-center px-2 underline-offset-4 ${f.sort === k ? "font-semibold underline" : "text-fg-muted hover:underline"}`}>
                {label}
              </Link>
            ))}
          </p>
        )}

        {rows.length === 0 ? (
          <EmptyState icon={<Briefcase />} title={EMPTY[f.tab]}>
            {active.length > 0 ? "Filtreleri gevşetmeyi dene." : "İlk tarama genelde gece çalışır. İlanlar geldiğinde burada listelenir."}
          </EmptyState>
        ) : (
          <ul className="grid gap-3">
            {rows.map((r) => (
              <JobCard key={r.job.id} job={r.job} myVote={r.myVote} myApp={r.myApp} interested={starred.has(r.job.id)} score={r.score} sources={r.sources} />
            ))}
          </ul>
        )}

        {pages > 1 && (
          <nav aria-label="Sayfalar" className="flex items-center justify-between text-sm">
            {f.page > 1 ? <Link href={jobHref(f, { page: f.page - 1 })} rel="prev" className="inline-flex min-h-11 items-center underline underline-offset-4">Önceki</Link> : <span />}
            <span className="caption-mono text-fg-muted">{f.page} / {pages}</span>
            {f.page < pages ? <Link href={jobHref(f, { page: f.page + 1 })} rel="next" className="inline-flex min-h-11 items-center underline underline-offset-4">Sonraki</Link> : <span />}
          </nav>
        )}
      </div>
    </>
  );
}
