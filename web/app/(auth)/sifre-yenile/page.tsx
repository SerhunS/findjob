import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { ResetForm } from "@/components/auth/reset-form";

export const metadata: Metadata = { title: "Şifre yenile", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function SifreYenilePage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  if (typeof token !== "string" || token.length < 16) notFound();
  return (
    <AuthShell eyebrow="Şifre yenileme · Tek kullanımlık" headline={<>Yeni şifre, <span className="text-fg-subtle">aynı hesap.</span></>}>
      <div className="grid gap-2">
        <h1 className="h1-display">Yeni şifreni belirle</h1>
        <p className="text-fg-muted">Link bir kez çalışır. Şifreni yalnızca sen yazarsın.</p>
      </div>
      <ResetForm token={token} />
    </AuthShell>
  );
}
