import * as React from "react";

/**
 * Kompakt başlık satırı (koyu tuval içinde, bant yok): küçük h1, yanında mono meta; altında ince çizgi.
 * `large` (ilan ayrıntısı): h1 28 px yarı kalın; `sub` ikinci satır (firma), `meta` üçüncü satır küçük ve soluk.
 * `dot`: başlığın önünde 6 px yeşil dekoratif nokta (firma başlığı).
 * `section` ve `no` eski çağrılar için kabul edilir ama gösterilmez.
 */
export function PageHeader({ lead, title, meta, large, sub, dot, children }: { no?: string; section?: string; lead?: string; title: string; meta?: string; large?: boolean; sub?: React.ReactNode; dot?: boolean; children?: React.ReactNode }) {
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-3 sm:px-6 lg:px-8">
        {large ? (
          <div className="grid gap-1.5 py-1">
            <h1 className="text-2xl font-semibold leading-tight tracking-tight text-accent-text sm:text-[28px]">{title}</h1>
            {sub}
            {meta && <p className="text-xs text-fg-muted">{meta}</p>}
          </div>
        ) : (
          <div className="flex min-h-8 flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className={`flex items-center gap-2 text-[15px] font-medium leading-6 tracking-tight ${dot ? "text-accent-text" : "text-fg"}`}>
              {dot && <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-accent" />}
              <span>
                {lead && <span className="text-fg-muted">{lead} </span>}
                {title}
              </span>
            </h1>
            {meta && <p className="caption-mono text-xs text-fg-muted">{meta}</p>}
          </div>
        )}
        {children}
      </div>
    </header>
  );
}
