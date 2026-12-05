import { ArrowRight, Loader2 } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const arrowBox = "ml-1 grid size-7 place-items-center rounded-[1px] bg-primary-foreground text-primary";

/** D2 §6.6: etiketin sağında kare içinde ok. Yalnız ilerleten birincil eylemlerde. */
export function ArrowLink({ href, children, className, variant }: { href: string; children: React.ReactNode; className?: string; variant?: "default" | "accent" }) {
  return (
    <Link href={href} className={cn(buttonVariants({ size: "lg", variant }), "pr-2", className)}>
      {children}
      <span className={cn(arrowBox, variant === "accent" && "bg-accent-fg text-accent")}>
        <ArrowRight className="size-4" aria-hidden="true" />
      </span>
    </Link>
  );
}

export function ArrowSubmit({ children, pending, pendingText, className, ...rest }: React.ComponentProps<"button"> & { pending?: boolean; pendingText: string }) {
  return (
    <button type="submit" disabled={pending || rest.disabled} className={cn(buttonVariants({ size: "lg" }), "pr-2", className)} {...rest}>
      {pending ? (
        <>
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          {pendingText}
        </>
      ) : (
        <>
          {children}
          <span className={arrowBox}>
            <ArrowRight className="size-4" aria-hidden="true" />
          </span>
        </>
      )}
    </button>
  );
}
