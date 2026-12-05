"use client";
import * as React from "react";
import { deleteAccount } from "@/app/(app)/profil/actions";
import { FormError } from "@/components/auth/form-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function DeleteAccount({ email }: { email: string }) {
  const [typed, setTyped] = React.useState("");
  const [state, action, pending] = React.useActionState(deleteAccount, null);
  return (
    <form action={action} className="grid gap-3 border border-bad p-4">
      <p className="text-sm text-fg-muted">Profilin, gerçeklerin ve CV&apos;lerin kalıcı olarak silinir. Verdiğin oylar kimliksiz kalır. Bu geri alınamaz.</p>
      <div className="grid gap-1.5">
        <Label htmlFor="sil-eposta">Onaylamak için e-posta adresini yaz: <span className="font-normal text-fg-muted">{email}</span></Label>
        <Input id="sil-eposta" name="email" type="email" autoComplete="off" spellCheck={false} value={typed} onChange={(e) => setTyped(e.target.value)} />
      </div>
      <FormError message={state?.error ?? null} />
      <Button type="submit" variant="destructive" className="w-fit" disabled={pending || typed.trim().toLowerCase() !== email.toLowerCase()}>
        {pending ? "Siliniyor…" : "Hesabımı sil"}
      </Button>
    </form>
  );
}
