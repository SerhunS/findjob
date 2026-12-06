"use client";
import { FileText, LogOut, Settings, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ThemeToggle } from "@/components/theme-switch";
import { Wordmark } from "@/components/wordmark";
import { Avatar } from "./avatar";
import { useSignOut } from "./sign-out";

export function TopBar({ name, email, admin }: { name: string; email: string; admin: boolean }) {
  const signOut = useSignOut();
  return (
    <div className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-bg pl-4 pr-2 pt-[env(safe-area-inset-top)] md:hidden">
      <Wordmark />
      <div className="flex items-center gap-1">
        <ThemeToggle remote className="size-11" />
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label="Hesap menüsü"
            className="grid size-11 place-items-center rounded-full"
          >
            <Avatar name={name} className="size-8 text-xs" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel className="max-w-56 truncate">{email}</DropdownMenuLabel>
            <DropdownMenuItem asChild>
              <Link href="/profil/hesap"><Settings aria-hidden="true" />Ayarlar</Link>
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
