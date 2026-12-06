"use client";
import Link from "next/link";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FREE_PLAN, PAID_PLANS, perMonth, priceOf, PRO_FEATURES, savingsPercent, type Audience, type Period } from "@/lib/plans";
import { cn } from "@/lib/utils";

function Segmented<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { id: T; label: string; badge?: string }[] }) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-md border border-line-strong bg-surface-2 p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn("inline-flex min-h-10 items-center gap-2 rounded-sm px-3 text-sm font-medium", value === o.id ? "bg-accent text-accent-fg" : "text-fg-muted hover:text-fg")}
        >
          {o.label}
          {o.badge && <span className={cn("text-xs", value === o.id ? "text-accent-fg" : "text-accent")}>{o.badge}</span>}
        </button>
      ))}
    </div>
  );
}

function Features({ items }: { items: readonly string[] }) {
  return (
    <ul className="grid gap-2 text-sm">
      {items.map((f) => (
        <li key={f} className="flex gap-2"><span aria-hidden="true" className="text-accent">✓</span>{f}</li>
      ))}
    </ul>
  );
}

/** Ücretsiz + seçilen ücretli plan. Modal ve /uyelik sayfası aynı bileşeni kullanır. */
export function PricingPlans() {
  const [aud, setAud] = React.useState<Audience>("individual");
  const [period, setPeriod] = React.useState<Period>("monthly");
  const plan = PAID_PLANS[aud];
  const save = savingsPercent(plan);
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Segmented<Audience> label="Plan türü" value={aud} onChange={setAud} options={[{ id: "individual", label: "Bireysel" }, { id: "student", label: "Öğrenci" }]} />
        <Segmented<Period> label="Süre" value={period} onChange={setPeriod} options={[{ id: "monthly", label: "Aylık" }, { id: "quarterly", label: "3 Aylık", badge: `%${save} tasarruf` }]} />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <section aria-labelledby="plan-ucretsiz" className="grid content-start gap-4 border border-line bg-surface p-5">
          <h3 id="plan-ucretsiz" className="text-lg font-semibold">{FREE_PLAN.name}</h3>
          <p className="font-display text-3xl font-semibold tabular">{FREE_PLAN.price} TL</p>
          <Features items={FREE_PLAN.features} />
          <p className="text-sm text-fg-muted">Şu anki planın</p>
        </section>
        <section aria-labelledby="plan-ucretli" className="grid content-start gap-4 border border-accent bg-surface p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 id="plan-ucretli" className="text-lg font-semibold">{plan.name}</h3>
            {period === "quarterly" && <Badge variant="ok">%{save} tasarruf</Badge>}
          </div>
          <div>
            <p className="font-display text-3xl font-semibold tabular" data-testid="plan-price">
              {priceOf(plan, period)} TL <span className="text-base font-normal text-fg-muted">{period === "monthly" ? "/ ay" : "/ 3 ay"}</span>
            </p>
            {period === "quarterly" && <p className="mt-1 text-sm text-fg-muted">aylık ~{perMonth(plan)} TL</p>}
          </div>
          {plan.needsStudent && (
            <p className="text-sm"><Link href="/uyelik#ogrenci" className="underline underline-offset-4">Öğrenci doğrulaması gerekli</Link></p>
          )}
          <Features items={PRO_FEATURES} />
          <Button type="button" disabled className="w-full">Ödeme yakında</Button>
        </section>
      </div>
    </div>
  );
}
