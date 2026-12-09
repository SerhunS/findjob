import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { StepProgress, WizardBar } from "@/components/onboarding/step-progress";
import { HedefFlow } from "@/components/onboarding/hedef-flow";
import { ArrowSubmit } from "@/components/arrow-button";
import { FactsEditor } from "@/components/profile/facts-editor";
import { PrefsForm } from "@/components/profile/prefs-form";
import { buttonVariants } from "@/components/ui/button";
import { db } from "@/db";
import { fact } from "@/db/schema";
import { finishOnboarding } from "@/app/(app)/profil/actions";
import { DEFAULT_PROFESSION } from "@/lib/taxonomy";
import { aiAvailable } from "@/lib/cv-ai";
import { isOnboarded, getProfile } from "@/lib/profile";
import { requireSession } from "@/lib/session";
import { PAGES, STEPS, pageAllowed, resumePage, type Page } from "@/lib/steps";
import { asc, eq } from "drizzle-orm";

export const metadata: Metadata = { title: "Başlangıç" };

export default async function AdimPage({ params }: { params: Promise<{ adim: string }> }) {
  const { adim } = await params;
  if (!(PAGES as readonly string[]).includes(adim)) notFound();
  const page = adim as Page;
  const { user } = await requireSession();
  const p = await getProfile(user.id);
  if (isOnboarded(p)) redirect("/profil");
  const step = p?.onboardingStep ?? 0;
  if (!pageAllowed(page, step)) redirect(`/baslangic/${resumePage(step)}`);

  if (page === "hedef") {
    return <HedefFlow initial={{ seniority: p?.seniority ?? [], profession: p?.profession ?? DEFAULT_PROFESSION, fields: p?.fields ?? [] }} kvkkDone={!!p?.kvkkAcceptedAt} />;
  }
  const n = STEPS.findIndex((s) => s.page === page) + 1;
  if (page === "tercihler") {
    return (
      <div className="grid gap-6">
        <StepProgress n={n} />
        <h1 className="h1-display">Nerede çalışmak istersin?</h1>
        <PrefsForm onboarding initial={{ locations: p!.locations, remoteOk: p!.remoteOk, languages: p!.languages }} />
      </div>
    );
  }
  const facts = await db.select({ id: fact.id, kind: fact.kind, data: fact.data }).from(fact).where(eq(fact.userId, user.id)).orderBy(asc(fact.sort), asc(fact.createdAt));
  return (
    <div className="grid gap-6">
      <StepProgress n={n} />
      <h1 className="h1-display">Gerçeklerin</h1>
      <p className="border-l-2 border-line-strong pl-3 text-sm text-fg-muted">Burada yazdıkların <strong className="text-fg">gerçeklerin</strong> olur. CV ve mailler yalnızca bunlardan üretilir. Şimdi boş geçip sonra da ekleyebilirsin.</p>
      <FactsEditor facts={facts as never} cv={{ aiAvailable: aiAvailable() }} />
      <WizardBar>
        <Link href="/baslangic/tercihler" className={buttonVariants({ variant: "outline", size: "lg" })}>Geri</Link>
        <form action={finishOnboarding}><ArrowSubmit pendingText="Bitiriliyor…">Bitir ve ilanlara geç</ArrowSubmit></form>
      </WizardBar>
    </div>
  );
}
