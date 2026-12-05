import * as React from "react";
import { cn } from "@/lib/utils";

/** Boş durum: kısa başlık + çözümü söyleyen açıklama (D2 durum kalıpları). */
export function EmptyState({ icon, title, children, className }: { icon?: React.ReactNode; title: string; children?: React.ReactNode; className?: string }) {
  return (
    <div role="status" className={cn("flex flex-col items-start gap-3 border border-dashed border-line-strong bg-surface p-6 sm:p-8", className)}>
      {icon && <span className="text-fg-muted [&_svg]:size-6" aria-hidden="true">{icon}</span>}
      <h2 className="text-lg font-semibold leading-tight">{title}</h2>
      {children && <div className="max-w-prose text-sm text-fg-muted">{children}</div>}
    </div>
  );
}
