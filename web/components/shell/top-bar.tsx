"use client";
import { FileText, LogOut, ShieldCheck, User } from "lucide-react";
import Link from "next/link";
import { ThemeCycle } from "@/components/theme-switch";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Wordmark } from "@/components/wordmark";
import { useSignOut } from "./sign-out";

function initials(name: string) {
  const p = name.trim().split(/\s+/);
  return ((p[0]?.[0] ?? "?") + (p.length > 1 ? p[p.length - 1][0] : "")).toLocaleUpperCase("tr-TR");
}

export function TopBar({ name, email, admin }: { name: string; email: string; admin: boolean }) {
  const signOut = useSignOut();
  return (
    <div data-surface="ink" className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-bg pl-4 pr-2 pt-[env(safe-area-inset-top)] md:hidden">
      <Wordmark href="/ilanlar" />
      <div className="flex items-center gap-1">
        <ThemeCycle />
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label="Hesap menüsü"
            className="grid size-11 place-items-center rounded-full"
          >
            <span className="grid size-9 place-items-center rounded-full border border-line-strong bg-surface-2 text-xs font-semibold">{initials(name)}</span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel className="max-w-56 truncate">{email}</DropdownMenuLabel>
            <DropdownMenuItem asChild>
              <Link href="/profil"><User aria-hidden="true" />Profil</Link>
            </DropdownMenuItem>
            {admin && (
              <DropdownMenuItem asChild>
                <Link href="/admin/davetler"><ShieldCheck aria-hidden="true" />Admin</Link>
              </DropdownMenuItem>
            )}
            <DropdownMenuItem asChild>
              <Link href="/kvkk"><FileText aria-hidden="true" />KVKK</Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={signOut}><LogOut aria-hidden="true" />Çıkış yap</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
