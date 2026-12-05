import Link from "next/link";
import { ThemeCycle } from "@/components/theme-switch";
import { Wordmark } from "@/components/wordmark";

export function AuthShell({ children, eyebrow, headline }: { children: React.ReactNode; eyebrow: string; headline: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside data-surface="ink" className="relative flex flex-col justify-between gap-10 overflow-hidden bg-bg px-6 pb-10 pt-[calc(1.25rem+env(safe-area-inset-top))] text-fg lg:px-12 lg:py-12">
        <div className="flex items-center justify-between">
          <Wordmark />
        </div>
        <div className="flex flex-col gap-4">
          <p className="caption-mono text-fg-muted">
            <span className="text-accent" aria-hidden="true">●</span> {eyebrow}
          </p>
          <p className="display-l max-lg:!text-[2.5rem]">{headline}</p>
        </div>
      </aside>
      <div className="flex flex-col">
        <div className="flex justify-end px-3 pt-2 lg:px-6 lg:pt-4">
          <ThemeCycle />
        </div>
        <main id="ana-icerik" className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center gap-6 px-6 pb-16 pt-6 lg:pt-0">
          {children}
          <p className="text-sm text-fg-muted">
            <Link href="/kvkk" className="underline underline-offset-4 hover:no-underline">KVKK aydınlatma metni</Link>
          </p>
        </main>
      </div>
    </div>
  );
}
