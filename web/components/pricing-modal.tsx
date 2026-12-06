"use client";
import { X } from "lucide-react";
import { Dialog } from "radix-ui";
import * as React from "react";
import { PricingPlans } from "@/components/pricing-plans";
import { Button } from "@/components/ui/button";

/** "Üyelik al" düğmesi + ortalanmış pencere. Radix: odak tuzağı, Esc, gövde kaydırma kilidi, aria-hidden. */
export function PricingModal({ variant = "default", size }: { variant?: "default" | "outline"; size?: "sm" }) {
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <Button type="button" variant={variant} size={size}>Üyelik al</Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay data-testid="pricing-backdrop" className="fixed inset-0 z-50 bg-[var(--scrim)] backdrop-blur-sm" />
        <Dialog.Content
          aria-modal="true"
          className="fixed left-1/2 top-1/2 z-50 max-h-[85vh] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain rounded-md border border-line-strong bg-bg p-5 text-fg sm:p-8 md:w-[60vw] md:max-w-5xl"
        >
          <div className="mb-6 flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="text-xl font-semibold">Üyelik planları</Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-fg-muted">Planını seç. Ödeme henüz açık değil.</Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <Button type="button" variant="ghost" size="icon" aria-label="Kapat"><X aria-hidden="true" /></Button>
            </Dialog.Close>
          </div>
          <PricingPlans />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
