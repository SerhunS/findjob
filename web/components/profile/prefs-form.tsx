"use client";
import Link from "next/link";
import * as React from "react";
import { savePrefs } from "@/app/(app)/profil/actions";
import { ArrowSubmit } from "@/components/arrow-button";
import { FormError } from "@/components/auth/form-error";
import { WizardBar } from "@/components/onboarding/step-progress";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { TagInput } from "./tag-input";

export const WORLDWIDE = "Dünya geneli";

/** Konum, uzaktan çalışma, diller. onboarding=true: alt çubukta Geri / Devam; değilse Kaydet. */
export function PrefsForm({ initial, onboarding }: { initial: { locations: string[]; remoteOk: boolean; languages: string[] }; onboarding?: boolean }) {
  const [locations, setLocations] = React.useState(initial.locations);
  const [languages, setLanguages] = React.useState(initial.languages);
  const [remote, setRemote] = React.useState(initial.remoteOk);
  const [state, action, pending] = React.useActionState(savePrefs, null);
  return (
    <form action={action} className="grid gap-6">
      <TagInput id="konum" name="locations" label="Konumlar" values={locations} onChange={setLocations} quick={[WORLDWIDE]} placeholder="Şehir veya ülke yaz: Manisa, Berlin…" suggest />
      <div className="flex items-center gap-3">
        <Checkbox id="remoteOk" checked={remote} onCheckedChange={(v) => setRemote(v === true)} />
        <Label htmlFor="remoteOk" className="font-normal">Uzaktan çalışmaya açığım</Label>
        {remote && <input type="hidden" name="remoteOk" value="on" />}
      </div>
      <TagInput id="diller" name="languages" label="Çalışabildiğin diller" values={languages} onChange={setLanguages} quick={["Türkçe", "İngilizce"]} placeholder="Almanca…" />
      <FormError message={state?.error ?? null} />
      {onboarding ? (
        <WizardBar>
          <Link href="/baslangic/hedef" className={buttonVariants({ variant: "outline", size: "lg" })}>Geri</Link>
          <ArrowSubmit pending={pending} pendingText="Kaydediliyor…">Devam et</ArrowSubmit>
        </WizardBar>
      ) : (
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={pending}>{pending ? "Kaydediliyor…" : "Kaydet"}</Button>
          {state?.ok && <p role="status" className="text-sm text-ok">Kaydedildi.</p>}
        </div>
      )}
    </form>
  );
}
