import { SkipLink } from "@/components/skip-link";
import { ThemeCycle } from "@/components/theme-switch";
import { Wordmark } from "@/components/wordmark";
import { requireSession } from "@/lib/session";

export default async function WizardLayout({ children }: { children: React.ReactNode }) {
  await requireSession();
  return (
    <div className="min-h-dvh">
      <SkipLink />
      <header className="mx-auto flex max-w-2xl items-center justify-between px-4 pt-[env(safe-area-inset-top)] sm:px-6">
        <div className="flex h-14 items-center"><Wordmark href="/baslangic" /></div>
        <ThemeCycle />
      </header>
      <main id="ana-icerik" tabIndex={-1} className="mx-auto max-w-2xl px-4 pb-32 pt-6 outline-none sm:px-6">{children}</main>
    </div>
  );
}
