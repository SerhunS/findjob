import type { Metadata } from "next";
import Link from "next/link";
import { DeleteAccount } from "@/components/profile/delete-account";
import { LogoutButton } from "@/components/shell/logout-button";
import { ThemeSwitch } from "@/components/theme-switch";
import { requireSession } from "@/lib/session";

export const metadata: Metadata = { title: "Hesap" };

export default async function HesapPage() {
  const { user } = await requireSession();
  return (
    <div className="grid max-w-xl gap-8">
      <section aria-labelledby="h-hesap" className="grid gap-2">
        <h2 id="h-hesap" className="text-lg font-semibold">Hesap</h2>
        <dl className="grid gap-1 text-sm">
          <div className="flex gap-2"><dt className="w-16 text-fg-muted">Ad</dt><dd className="min-w-0 break-words">{user.name}</dd></div>
          <div className="flex gap-2"><dt className="w-16 text-fg-muted">E-posta</dt><dd className="min-w-0 break-all">{user.email}</dd></div>
        </dl>
      </section>
      <section aria-labelledby="h-tema" className="grid gap-3">
        <h2 id="h-tema" className="text-lg font-semibold">Görünüm</h2>
        <ThemeSwitch className="w-fit" />
        <p className="text-sm text-fg-muted">Sistem seçiliyken cihazının açık ya da karanlık tercihini izler.</p>
      </section>
      <section aria-labelledby="h-oturum" className="grid gap-3">
        <h2 id="h-oturum" className="text-lg font-semibold">Oturum ve veri</h2>
        <LogoutButton />
        <p className="text-sm text-fg-muted">Şifre değiştirme sonraki aşamada eklenecek. <Link href="/kvkk" className="underline underline-offset-4">KVKK aydınlatma metni</Link></p>
      </section>
      <section aria-labelledby="h-sil" className="grid gap-3">
        <h2 id="h-sil" className="text-lg font-semibold">Hesabı sil</h2>
        <DeleteAccount email={user.email} />
      </section>
    </div>
  );
}
