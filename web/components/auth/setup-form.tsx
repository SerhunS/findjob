"use client";
import * as React from "react";
import { kurulumYap } from "@/app/(auth)/kurulum/actions";
import { ArrowSubmit } from "@/components/arrow-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormError } from "./form-error";
import { PasswordField } from "./password-field";

export function SetupForm({ token }: { token: string }) {
  const [state, action, pending] = React.useActionState(kurulumYap, null);
  return (
    <form action={action} className="grid gap-5">
      <input type="hidden" name="token" value={token} />
      <div className="grid gap-2">
        <Label htmlFor="name">Ad soyad</Label>
        <Input id="name" name="name" autoComplete="name" required minLength={2} maxLength={80} placeholder="Ayşe Yılmaz" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="email">E-posta</Label>
        <Input id="email" name="email" type="email" inputMode="email" autoComplete="email" spellCheck={false} required placeholder="ornek@eposta.com" />
      </div>
      <PasswordField id="password" label="Şifre" autoComplete="new-password" minLength={10} hint="En az 10 karakter." />
      <FormError message={state?.error ?? null} />
      <ArrowSubmit pending={pending} pendingText="Hesap oluşturuluyor…" className="w-full justify-between">Admin hesabını oluştur</ArrowSubmit>
    </form>
  );
}
