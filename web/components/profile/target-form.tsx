"use client";
import * as React from "react";
import { saveTarget } from "@/app/(app)/profil/actions";
import { FormError } from "@/components/auth/form-error";
import { Button } from "@/components/ui/button";
import { FieldPicker, SeniorityPicker, TargetHidden, type Target } from "./target-pickers";

/** /profil: seviye + alan düzenleme. */
export function TargetForm({ initial }: { initial: Target }) {
  const [t, setT] = React.useState(initial);
  const [state, action, pending] = React.useActionState(saveTarget, null);
  return (
    <form action={action} className="grid gap-6">
      <TargetHidden value={t} />
      <SeniorityPicker value={t} onChange={setT} />
      <FieldPicker value={t} onChange={setT} />
      <FormError message={state?.error ?? null} />
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>{pending ? "Kaydediliyor…" : "Kaydet"}</Button>
        {state?.ok && <p role="status" className="text-sm text-ok">Kaydedildi.</p>}
      </div>
    </form>
  );
}
