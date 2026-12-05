import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";
import { getSession } from "@/lib/session";
import { safeNext } from "@/lib/utils";

export const metadata: Metadata = { title: "Giriş" };

export default async function GirisPage({ searchParams }: { searchParams: Promise<{ sonra?: string }> }) {
  const { sonra } = await searchParams;
  if (await getSession()) redirect(safeNext(sonra));
  return (
    <AuthShell eyebrow="Davetli · Ücretsiz" headline={<>İşi sen seç. <span className="text-fg-subtle">Gerisini</span> hazırlayalım.</>}>
      <h1 className="h1-display">Giriş yap</h1>
      <LoginForm next={sonra} />
    </AuthShell>
  );
}
