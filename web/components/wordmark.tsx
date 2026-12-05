import Link from "next/link";
import { cn } from "@/lib/utils";

export function Wordmark({ className, href = "/", as = "link" }: { className?: string; href?: string; as?: "link" | "span" }) {
  const inner = (
    <>
      findjob<span className="text-accent" aria-hidden="true">.</span>
    </>
  );
  const cls = cn("font-display text-xl font-extrabold tracking-[-0.04em] text-fg", className);
  if (as === "span")
    return (
      <span className={cls} translate="no" aria-label="findjob">
        {inner}
      </span>
    );
  return (
    <Link href={href} className={cls} translate="no" aria-label="findjob ana sayfa">
      {inner}
    </Link>
  );
}
