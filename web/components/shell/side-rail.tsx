"use client";
import { LogOut, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeSwitch } from "@/components/theme-switch";
import { Wordmark } from "@/components/wordmark";
import { NAV, PROFILE_NAV, isActive } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { useSignOut } from "./sign-out";

function RailLink({ href, n, label, icon: Icon }: { href: string; n?: string; label: string; icon: React.ComponentType<{ className?: string }> }) {
  const pathname = usePathname();
  const on = isActive(pathname, href);
  return (
    <Link
      href={href}
      aria-label={label}
      aria-current={on ? "page" : undefined}
      className={cn(
        "group relative flex min-h-11 items-center gap-3 px-5 text-sm text-fg-muted hover:bg-surface-2 hover:text-fg max-lg:justify-center max-lg:px-0",
        on && "font-semibold text-fg",
      )}
    >
      {on && <span aria-hidden="true" className="absolute inset-y-1 left-0 w-0.5 bg-accent" />}
      {n ? <span className="caption-mono w-6 shrink-0 text-fg-subtle max-lg:hidden">{n}</span> : null}
      <Icon className="size-[18px] shrink-0 lg:hidden" aria-hidden="true" />
      <span className="max-lg:sr-only">{label}</span>
    </Link>
  );
}

export function SideRail({ name, admin }: { name: string; admin: boolean }) {
  const signOut = useSignOut();
  return (
    <aside
      data-surface="ink"
      aria-label="Ana gezinme"
      className="fixed inset-y-0 left-0 z-30 hidden w-16 flex-col border-r border-line bg-bg md:flex lg:w-[232px]"
    >
      <div className="flex h-16 items-center px-5 max-lg:justify-center max-lg:px-0">
        <Wordmark className="max-lg:hidden" />
        <Link href="/" aria-label="findjob ana sayfa" className="font-display text-xl font-extrabold lg:hidden" translate="no">
          f<span className="text-accent">.</span>
        </Link>
      </div>
      <nav className="flex flex-1 flex-col py-2" aria-label="Bölümler">
        {NAV.map((i) => (
          <RailLink key={i.href} href={i.href} n={i.n} label={i.label} icon={i.icon} />
        ))}
        <div className="my-3 border-t border-line" role="presentation" />
        <RailLink href={PROFILE_NAV.href} n={PROFILE_NAV.n} label={PROFILE_NAV.label} icon={PROFILE_NAV.icon} />
        {admin && <RailLink href="/admin/davetler" label="Admin" icon={ShieldCheck} />}
      </nav>
      <div className="flex flex-col gap-3 border-t border-line p-4 max-lg:items-center max-lg:p-2">
        <ThemeSwitch className="max-lg:hidden" />
        <div className="flex items-center justify-between gap-2 max-lg:flex-col">
          <span className="min-w-0 truncate text-sm text-fg-muted max-lg:hidden">{name}</span>
          <button
            type="button"
            onClick={signOut}
            aria-label="Çıkış yap"
            className="grid size-11 shrink-0 place-items-center rounded-sm text-fg-muted hover:bg-surface-2 hover:text-fg"
          >
            <LogOut className="size-[18px]" aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  );
}
