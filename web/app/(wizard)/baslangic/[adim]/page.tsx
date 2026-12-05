import type { Metadata } from "next";
import { ClipboardList } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLink } from "@/components/arrow-button";
import { EmptyState } from "@/components/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { STEPS } from "@/lib/steps";

export const metadata: Metadata = { title: "Başlangıç" };

export default async function AdimPage({ params }: { params: Promise<{ adim: string }> }) {
  const { adim } = await params;
  const i = STEPS.findIndex((s) => s.key === adim);
  if (i < 0) notFound();
  const step = STEPS[i];
  const prev = STEPS[i - 1];
  const next = STEPS[i + 1];
  const pct = Math.round(((i + 1) / STEPS.length) * 100);
  return (
    <div className="grid gap-6">
      <div className="grid gap-3">
        <p className="caption-mono text-fg-muted">Adım {i + 1}/{STEPS.length} · {step.label}</p>
        <div role="progressbar" aria-label="Başlangıç ilerlemesi" aria-valuemin={0} aria-valuemax={STEPS.length} aria-valuenow={i + 1} aria-valuetext={`${STEPS.length} adımın ${i + 1}. adımı`} className="h-1 bg-surface-2">
          <div className="h-full bg-fg" style={{ width: `${pct}%` }} />
        </div>
      </div>
      <h1 className="h1-display"><span className="text-fg-subtle">{step.label}</span> bilgilerin</h1>
      <p className="border-l-2 border-accent pl-3 text-sm text-fg-muted">Burada yazdıkların <strong className="text-fg">gerçeklerin</strong> olur. CV ve mailler yalnızca bunlardan üretilir.</p>
      <EmptyState icon={<ClipboardList />} title="Bu adımın formu henüz hazır değil.">
        Şimdilik adımlar arasında gezinebilirsin; bilgilerin sonraki sürümde buradan girilecek.
      </EmptyState>
      <div className="fixed inset-x-0 bottom-0 border-t border-line bg-bg pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {prev ? <Link href={`/baslangic/${prev.key}`} className={buttonVariants({ variant: "outline", size: "lg" })}>Geri</Link> : <span />}
          {next ? <ArrowLink href={`/baslangic/${next.key}`}>Devam et</ArrowLink> : <ArrowLink href="/ilanlar">Bitir ve panele geç</ArrowLink>}
        </div>
      </div>
    </div>
  );
}
