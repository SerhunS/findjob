"use client";
import Link from "next/link";
import * as React from "react";
import { saveTarget } from "@/app/(app)/profil/actions";
import { ArrowSubmit } from "@/components/arrow-button";
import { FormError } from "@/components/auth/form-error";
import { FieldPicker, SeniorityPicker, TargetHidden, type Target } from "@/components/profile/target-pickers";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { validateSearchProfile } from "@/lib/taxonomy";
import { StepProgress, WizardBar } from "./step-progress";

const TITLES = ["Önce gizlilik", "Hangi seviyedesin?", "Hangi alanlarda arıyorsun?"];

/** Adım 1–3: KVKK, seviye, alan. Satır üç seçimle tek eylemde yazılır (bkz. lib/steps.ts). */
export function HedefFlow({ initial, kvkkDone }: { initial: Target; kvkkDone: boolean }) {
  // shortcut: ilk üç adımın seçimleri sayfa yenilenirse kaybolur; satır alan seçilince kaydedilir.
  const [sub, setSub] = React.useState(kvkkDone ? 1 : 0);
  const [t, setT] = React.useState(initial);
  const [kvkk, setKvkk] = React.useState(kvkkDone);
  const [state, action, pending] = React.useActionState(saveTarget, null);
  const targetOk = validateSearchProfile(t).length === 0;
  const canNext = sub === 0 ? kvkk : sub === 1 ? t.seniority.length > 0 : targetOk;

  return (
    <form action={action} className="grid gap-6" onSubmit={(e) => { if (sub < 2) { e.preventDefault(); if (canNext) setSub(sub + 1); } }}>
      <StepProgress n={sub + 1} />
      <h1 className="h1-display">{TITLES[sub]}</h1>
      <TargetHidden value={t} />
      {kvkk && <input type="hidden" name="kvkk" value="on" />}

      {sub === 0 && (
        <div className="grid gap-5 border border-line bg-surface p-5">
          <ul className="grid list-disc gap-2 pl-5 text-sm text-fg-muted">
            <li>Saklananlar: hesabın, arama profilin, CV gerçeklerin ve hazırlanan CV&apos;ler. Yalnızca sen görürsün.</li>
            <li>Ortak havuza yalnızca ilanlar, firmalar ve doğrulama oyları girer; kişisel bilgilerin girmez.</li>
            <li>Hesabını sildiğinde kişisel verilerin silinir. Verdiğin oylar kimliksiz kalır.</li>
          </ul>
          <div className="flex items-start gap-3">
            <Checkbox id="kvkk" checked={kvkk} onCheckedChange={(v) => setKvkk(v === true)} className="mt-0.5" />
            <Label htmlFor="kvkk" className="font-normal">
              <Link href="/kvkk" target="_blank" className="underline underline-offset-4">KVKK aydınlatma metnini</Link> okudum ve onaylıyorum.
            </Label>
          </div>
        </div>
      )}
      {sub === 1 && <SeniorityPicker value={t} onChange={setT} />}
      {sub === 2 && <FieldPicker value={t} onChange={setT} />}

      <FormError message={state?.error ?? null} />
      <WizardBar>
        {sub > 0 && !(kvkkDone && sub === 1) ? <Button type="button" variant="outline" size="lg" onClick={() => setSub(sub - 1)}>Geri</Button> : <span />}
        <ArrowSubmit pending={pending} pendingText="Kaydediliyor…" disabled={!canNext}>{sub < 2 ? "Devam et" : "Kaydet ve devam et"}</ArrowSubmit>
      </WizardBar>
    </form>
  );
}
