import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/lib/utils";

const badgeVariants = cva("inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 text-xs font-medium leading-5", {
  variants: {
    variant: {
      default: "border-line-strong text-fg",
      ok: "border-ok text-ok",
      warn: "border-warn text-warn",
      bad: "border-bad text-bad",
      muted: "border-line text-fg-muted",
    },
  },
  defaultVariants: { variant: "default" },
});

export function Badge({ className, variant, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />;
}
