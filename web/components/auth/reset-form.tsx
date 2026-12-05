"use client";
import * as React from "react";
import { sifreYenile } from "@/app/(auth)/sifre-yenile/actions";
import { ArrowSubmit } from "@/components/arrow-button";
import { FormError } from "./form-error";
import { PasswordField } from "./password-field";

export function ResetForm({ token }: { token: string }) {
  const [state, action, pending] = React.useActionState(sifreYenile, null);
  return (
    <form action={action} className="grid gap-5">
      <input type="hidden" name="token" value={token} />
      <PasswordField id="password" label="Yeni şifre" autoComplete="new-password" minLength={10} hint="En az 10 karakter." />
      <FormError message={state?.error ?? null} />
      <ArrowSubmit pending={pending} pendingText="Kaydediliyor…" className="w-full justify-between">Şifreyi kaydet</ArrowSubmit>
    </form>
  );
}
