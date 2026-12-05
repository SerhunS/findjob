import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { SetupForm } from "@/components/auth/setup-form";
import { setupOpen } from "@/lib/setup";

export const metadata: Metadata = { title: "Kurulum", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

export default async function KurulumPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  if (typeof token !== "string" || !(await setupOpen(token))) notFound();
  return (
    <AuthShell eyebrow="İlk kurulum · Tek seferlik" headline={<>İlk hesap <span className="text-fg-subtle">senin.</span></>}>
      <div className="grid gap-2">
        <h1 className="h1-display">Admin hesabını oluştur</h1>
        <p className="text-fg-muted">Bu sayfa yalnızca bir kez açılır. Şifreni sadece sen yazarsın.</p>
      </div>
      <SetupForm token={token} />
    </AuthShell>
  );
}
