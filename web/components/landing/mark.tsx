import { cn } from "@/lib/utils";

/** Logo işareti: dört odak köşesi ve ortada "fj". Renk currentColor'dan gelir. */
export function Mark({ className, animate = false }: { className?: string; animate?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={cn("shrink-0", animate && "fj-mark-anim", className)}>
      <g fill="none" stroke="currentColor" strokeWidth="3.4">
        <path d="M4 18V4h14" />
        <path d="M46 4h14v14" />
        <path d="M4 46v14h14" />
        <path d="M60 46v14H46" />
      </g>
      <text x="32" y="42" textAnchor="middle" fill="currentColor" fontFamily="var(--font-serif)" fontStyle="italic" fontWeight="600" fontSize="30">
        fj
      </text>
    </svg>
  );
}
