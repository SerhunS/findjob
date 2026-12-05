"use client";
import { useRouter } from "next/navigation";
import * as React from "react";
import { ArrowSubmit } from "@/components/arrow-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import { safeNext } from "@/lib/utils";
import { FormError } from "./form-error";
import { PasswordField } from "./password-field";

export function LoginForm({ next }: { next?: string }) {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const errRef = React.useRef<HTMLDivElement>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const fd = new FormData(e.currentTarget);
    const { error } = await authClient.signIn.email({ email: String(fd.get("email")).trim(), password: String(fd.get("password")) });
    if (error) {
      setPending(false);
      setError(
        error.status === 429
          ? "Çok fazla deneme. Bir dakika sonra tekrar dene."
          : "E-posta veya şifre hatalı. Şifreni unuttuysan davet eden kişiden sıfırlama linki iste.",
      );
      queueMicrotask(() => errRef.current?.focus());
      return;
    }
    router.replace(safeNext(next));
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-5" noValidate={false}>
      <div className="grid gap-2">
        <Label htmlFor="email">E-posta</Label>
        <Input id="email" name="email" type="email" inputMode="email" autoComplete="email" spellCheck={false} required placeholder="ornek@eposta.com" />
      </div>
      <PasswordField id="password" label="Şifre" autoComplete="current-password" />
      <FormError ref={errRef} message={error} />
      <ArrowSubmit pending={pending} pendingText="Giriş yapılıyor…" className="w-full justify-between">Giriş yap</ArrowSubmit>
      <p className="text-sm text-fg-muted">Bu cihazda 30 gün açık kalırsın.</p>
    </form>
  );
}
