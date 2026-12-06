import type { Metadata } from "next";
import { count, desc, isNull } from "drizzle-orm";
import { AdminTabs } from "@/components/admin/admin-tabs";
import { FillDescriptions } from "@/components/admin/fill-descriptions";
import { ScanNow } from "@/components/admin/scan-now";
import { SummaryTable } from "@/components/admin/summary-table";
import { PageHeader } from "@/components/page-header";
import type { Summary } from "@/collect/run";
import { quotaSummary } from "@/collect/quota";
import { db } from "@/db";
import { countMissingDescriptions } from "@/lib/job-detail";
import { collectRun, company, job } from "@/db/schema";

export const metadata: Metadata = { title: "Tarama" };
export const dynamic = "force-dynamic";
export const maxDuration = 300; // "Şimdi ilan tara" sunucu eylemi bu sınırı kullanır

export default async function TaramaPage() {
  const [[jobs], [companies], [last], missing, kota] = await Promise.all([
    db.select({ n: count() }).from(job).where(isNull(job.closedAt)),
    db.select({ n: count() }).from(company),
    db.select().from(collectRun).orderBy(desc(collectRun.startedAt)).limit(1),
    countMissingDescriptions(),
    quotaSummary(db),
  ]);
  return (
    <>
      <PageHeader section="ADMİN" lead="İlan" title="taraması" meta={`${jobs.n} açık ilan · ${companies.n} firma`} />
      <div className="mx-auto grid max-w-5xl min-w-0 grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <AdminTabs />
        <section aria-labelledby="son" className="grid gap-3 border border-line bg-surface p-4 sm:p-5">
          <h2 id="son" className="text-lg font-semibold">Son tarama</h2>
          <p className="text-sm text-fg-muted">Her kaynak için taramanın ne getirdiğini gösterir; hata varsa o kaynağın ilanları güncellenmemiş demektir. Sütunların anlamı tablonun altında.</p>
          <p className="text-sm text-fg-muted" data-testid="linkedin-kota">
            LinkedIn kotası: JSearch {kota.jsearch.used}/{kota.jsearch.limit}, Apify {kota.apify.used}/{kota.apify.limit} bu ay
          </p>
          {last ? (
            <>
              <p className="text-sm text-fg-muted" data-testid="son-tarama">
                {new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Istanbul" }).format(last.startedAt)} · tetikleyen: {last.trigger}
              </p>
              <SummaryTable summary={last.summary as Summary} />
            </>
          ) : (
            <p className="text-sm text-fg-muted">Henüz tarama kaydı yok.</p>
          )}
        </section>
        <section aria-labelledby="simdi" className="grid gap-3 border border-line bg-surface p-4 sm:p-5">
          <h2 id="simdi" className="text-lg font-semibold">Şimdi tara</h2>
          <p className="text-sm text-fg-muted">Her gün 03:00&apos;te (İstanbul) otomatik çalışır. Elle tarama en fazla ~4,5 dakika sürer; sayfayı kapatma.</p>
          <ScanNow />
        </section>
        <section aria-labelledby="aciklama" className="grid gap-3 border border-line bg-surface p-4 sm:p-5">
          <h2 id="aciklama" className="text-lg font-semibold">Açıklamaları tamamla</h2>
          <p className="text-sm text-fg-muted" data-testid="eksik-aciklama">
            {missing === 0
              ? "Eksik açıklama yok. Yeni kariyer.net ilanları geldiğinde gece taraması açıklamaları kendisi tamamlar (her gece en çok 120 tane)."
              : `${missing} kariyer.net ilanının açıklaması eksik. Seviye ve alan açıklamadan hesaplandığı için eksik olanlar belirsiz görünür. Düğme yalnızca eksik açıklamaları çeker (en fazla ~4 dakika); gece taraması da her gece 120 tanesini tamamlar.`}
          </p>
          <FillDescriptions />
        </section>
      </div>
    </>
  );
}
