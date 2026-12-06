"use client";
import * as React from "react";
import { sendCode, verifyCode } from "@/app/(app)/uyelik/actions";
import { FormError } from "@/components/auth/form-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function StudentVerify({ defaultEmail, pending }: { defaultEmail: string; pending: boolean }) {
  const [send, sendAction, sending] = React.useActionState(sendCode, null);
  const [verify, verifyAction, verifying] = React.useActionState(verifyCode, null);
  return (
    <div className="grid max-w-md gap-6">
      <form action={sendAction} className="grid gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="okul-eposta">Okul e-postası</Label>
          <Input id="okul-eposta" name="email" type="email" required autoComplete="email" spellCheck={false} defaultValue={defaultEmail} placeholder="ad@okul.edu.tr" />
        </div>
        <FormError message={send?.error ?? null} />
        {send?.info && <p role="status" className="text-sm text-ok">{send.info}</p>}
        <Button type="submit" variant="outline" className="w-fit" disabled={sending}>{sending ? "Gönderiliyor…" : "Kod gönder"}</Button>
      </form>
      {pending && (
        <form action={verifyAction} className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="dogrulama-kodu">6 haneli kod</Label>
            <Input id="dogrulama-kodu" name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required autoComplete="one-time-code" />
          </div>
          <FormError message={verify?.error ?? null} />
          <Button type="submit" className="w-fit" disabled={verifying}>{verifying ? "Doğrulanıyor…" : "Doğrula"}</Button>
        </form>
      )}
    </div>
  );
}
