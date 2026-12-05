import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignUpForm } from "@/components/auth/signup-form";
import { buttonVariants } from "@/components/ui/button";
import { INVITE_MESSAGES, inspectInvite } from "@/lib/invites";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "Davet" };

const TITLES = {
  INVITE_REQUIRED: "Davet kodu yok",
  INVITE_NOT_FOUND: "Davet geçersiz",
  INVITE_USED: "Davet kullanılmış",
  INVITE_EXPIRED: "Davetin süresi dolmuş",
  INVITE_REVOKED: "Davet iptal edilmiş",
  USER_LIMIT: "Kullanıcı sınırı doldu",
} as const;

export default async function DavetPage({ params }: { params: Promise<{ kod: string }> }) {
  const { kod } = await params;
  if (await getSession()) redirect("/ilanlar");
  const r = await inspectInvite(decodeURIComponent(kod));
  return (
    <AuthShell eyebrow="Davetle kayıt" headline={<>Bir <span className="text-fg-subtle">davetin</span> var.</>}>
      {r.ok ? (
        <>
          <div className="grid gap-2">
            <h1 className="h1-display">Hesap oluştur</h1>
            <p className="text-fg-muted">{r.inviter} seni davet etti.</p>
          </div>
          <SignUpForm code={decodeURIComponent(kod)} />
        </>
      ) : (
        <div className="grid gap-4" role="status">
          <h1 className="h1-display">{TITLES[r.error]}</h1>
          <p className="text-fg-muted">{INVITE_MESSAGES[r.error]}</p>
          <Link href="/giris" className={buttonVariants({ variant: "outline", className: "w-fit" })}>Giriş sayfasına git</Link>
        </div>
      )}
    </AuthShell>
  );
}
