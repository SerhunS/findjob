import { cn } from "@/lib/utils";

export function initials(name: string) {
  const p = name.trim().split(/\s+/);
  return ((p[0]?.[0] ?? "?") + (p.length > 1 ? p[p.length - 1][0] : "")).toLocaleUpperCase("tr-TR");
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("grid size-6 shrink-0 place-items-center rounded-full border border-line-strong bg-surface-2 font-mono text-[10px] font-medium text-fg", className)}>
      {initials(name)}
    </span>
  );
}
