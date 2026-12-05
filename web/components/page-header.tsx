import * as React from "react";

/**
 * Kompakt başlık satırı (koyu tuval içinde, bant yok): küçük h1, yanında mono meta; altında ince çizgi.
 * `section` ve `no` eski çağrılar için kabul edilir ama gösterilmez.
 */
export function PageHeader({ lead, title, meta, children }: { no?: string; section?: string; lead?: string; title: string; meta?: string; children?: React.ReactNode }) {
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex min-h-8 flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="text-[15px] font-medium leading-6 tracking-tight text-fg">
            {lead && <span className="text-fg-muted">{lead} </span>}
            {title}
          </h1>
          {meta && <p className="caption-mono text-xs text-fg-muted">{meta}</p>}
        </div>
        {children}
      </div>
    </header>
  );
}
