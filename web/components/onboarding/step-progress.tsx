import { STEPS } from "@/lib/steps";

/** n: 1 tabanlı adım numarası. */
export function StepProgress({ n }: { n: number }) {
  return (
    <div className="grid gap-3">
      <p className="caption-mono text-fg-muted">Adım {n}/{STEPS.length} · {STEPS[n - 1].label}</p>
      <div role="progressbar" aria-label="Başlangıç ilerlemesi" aria-valuemin={0} aria-valuemax={STEPS.length} aria-valuenow={n} aria-valuetext={`${STEPS.length} adımın ${n}. adımı`} className="h-1 bg-surface-2">
        <div className="h-full bg-fg" style={{ width: `${(n / STEPS.length) * 100}%` }} />
      </div>
    </div>
  );
}

/** Alt sabit eylem çubuğu (geri / devam). */
export function WizardBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 border-t border-line bg-bg pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3 sm:px-6">{children}</div>
    </div>
  );
}
