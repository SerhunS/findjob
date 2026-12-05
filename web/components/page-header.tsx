import * as React from "react";

/**
 * D2 §3: koyu bant, iki tonlu h1 (ilk kısım soluk), mono meta satırı.
 * `no` mono etiketin başında bölüm numarası.
 */
export function PageHeader({ no, section, lead, title, meta, children }: { no?: string; section?: string; lead?: string; title: string; meta?: string; children?: React.ReactNode }) {
  return (
    <header data-surface="ink" className="relative overflow-hidden border-b border-line bg-bg">
      <div className="relative mx-auto flex max-w-5xl flex-col gap-3 px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
        {section && (
          <p className="caption-mono text-fg-muted">
            {no ? `${no} / ` : ""}{section}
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
