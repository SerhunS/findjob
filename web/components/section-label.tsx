import { cn } from "@/lib/utils";

/** Dev dikey kontur etiket (yalnız ≥1024 px, dekoratif) + mobilde küçük yatay etiket. */
export function SectionLabel({ children, className }: { children: string; className?: string }) {
  return (
    <>
      <p className={cn("caption-mono mb-6 text-fg-muted lg:hidden", className)}>
        <span className="text-accent" aria-hidden="true">/</span> {children}
      </p>
      <span
        aria-hidden="true"
        className="label-giant pointer-events-none absolute left-2 top-0 hidden !text-[clamp(5rem,9vw,9rem)] [writing-mode:vertical-rl] rotate-180 lg:block"
      >
        / {children}
      </span>
    </>
  );
}
