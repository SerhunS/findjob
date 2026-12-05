import * as React from "react";

/**
 * D2 §3: koyu bant, iki tonlu h1 (ilk kısım soluk), mono meta satırı.
 * `no` büyük kontur rakamı ≥1024 px'te sağda, dekoratif.
 */
export function PageHeader({ no, section, lead, title, meta, children }: { no?: string; section?: string; lead?: string; title: string; meta?: string; children?: React.ReactNode }) {
  return (
    <header data-surface="ink" className="relative overflow-hidden border-b border-line bg-bg">
      {no && (
        <span aria-hidden="true" className="label-giant pointer-events-none absolute -bottom-4 right-6 hidden lg:block">
          {no}
        </span>
      )}
      <div className="relative mx-auto flex max-w-5xl flex-col gap-3 px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        {section && (
          <p className="caption-mono text-fg-muted">
            <span className="text-accent" aria-hidden="true">/</span> {no ? `${no} ` : ""}{section}
          </p>
        )}
        <h1 className="h1-display text-fg">
          {lead && <span className="text-fg-subtle">{lead} </span>}
          {title}
        </h1>
        {meta && <p className="caption-mono text-fg-muted">{meta}</p>}
        {children}
      </div>
    </header>
  );
}
