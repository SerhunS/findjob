"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { ArrowSubmit } from "@/components/arrow-button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormError } from "./form-error";
import { PasswordField } from "./password-field";

const KNOWN: Record<string, string> = {
  USER_ALREADY_EXISTS: "Bu e-posta ile zaten bir hesap var.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "Bu e-posta ile zaten bir hesap var.",
  PASSWORD_TOO_SHORT: "Şifre en az 10 karakter olmalı.",
  INVALID_EMAIL: "E-posta adresi geçerli görünmüyor.",
};

export function SignUpForm({ code }: { code: string }) {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [kvkk, setKvkk] = React.useState(false);
  const errRef = React.useRef<HTMLDivElement>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!kvkk) {
      setError("Devam etmek için aydınlatma metnini okuduğunu onaylamalısın.");
      queueMicrotask(() => errRef.current?.focus());
      return;
    }
    setPending(true);
    setError(null);
    const fd = new FormData(e.currentTarget);
    let res: Response;
    try {
      res = await fetch("/api/auth/sign-up/email", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: String(fd.get("name")).trim(),
          email: String(fd.get("email")).trim(),
          password: String(fd.get("password")),
          inviteCode: code,
        }),
      });
    } catch {
      setPending(false);
      setError("Bağlantı kurulamadı. İnternetini kontrol edip yeniden dene.");
      return;
    }
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
      setPending(false);
      setError(
        res.status === 429
          ? "Çok fazla deneme. Bir dakika sonra tekrar dene."
          : body.code?.startsWith("INVITE_") || body.code === "USER_LIMIT"
            ? (body.message ?? "Davet geçersiz.")
            : (KNOWN[body.code ?? ""] ?? "Kayıt tamamlanamadı. Bilgilerini kontrol edip tekrar dene."),
      );
      queueMicrotask(() => errRef.current?.focus());
      return;
    }
    router.replace("/baslangic/kimlik");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-5">
      <div className="grid gap-2">
        <Label htmlFor="name">Ad soyad</Label>
        <Input id="name" name="name" autoComplete="name" required minLength={2} maxLength={80} placeholder="Ayşe Yılmaz" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="email">E-posta</Label>
        <Input id="email" name="email" type="email" inputMode="email" autoComplete="email" spellCheck={false} required placeholder="ornek@eposta.com" />
      </div>
      <PasswordField id="password" label="Şifre" autoComplete="new-password" minLength={10} hint="En az 10 karakter." />
      <div className="flex items-start gap-3">
        <Checkbox id="kvkk" checked={kvkk} onCheckedChange={(v) => setKvkk(v === true)} className="mt-0.5" />
        <Label htmlFor="kvkk" className="font-normal">
          <Link href="/kvkk" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">Aydınlatma metnini<span className="sr-only"> (yeni sekmede açılır)</span></Link> okudum.
        </Label>
      </div>
      <FormError ref={errRef} message={error} />
      <ArrowSubmit pending={pending} pendingText="Hesap oluşturuluyor…" className="w-full justify-between">Hesap oluştur</ArrowSubmit>
    </form>
  );
}
