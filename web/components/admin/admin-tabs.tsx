"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/admin/saglik", label: "Sağlık" },
  { href: "/admin/davetler", label: "Davetler" },
  { href: "/admin/kullanicilar", label: "Kullanıcılar" },
  { href: "/admin/tarama", label: "Tarama" },
];

export function AdminTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin bölümleri">
      <ul className="flex gap-1 border-b border-line">
        {TABS.map((t) => {
          const on = pathname === t.href || pathname.startsWith(t.href + "/");
          return (
            <li key={t.href}>
              <Link href={t.href} aria-current={on ? "page" : undefined} className={cn("-mb-px inline-flex min-h-11 items-center border-b-2 px-3 text-sm", on ? "border-accent font-semibold" : "border-transparent text-fg-muted hover:text-fg")}>
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
