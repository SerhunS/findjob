"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/profil/arama", label: "Arama profili" },
  { href: "/profil/gercekler", label: "Gerçekler" },
  { href: "/profil/cv", label: "Genel CV" },
  { href: "/profil/belgeler", label: "Belgeler" },
  { href: "/profil/hesap", label: "Hesap" },
];

export function ProfileTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Profil bölümleri" className="-mx-4 overflow-x-auto overscroll-x-contain px-4 sm:mx-0 sm:px-0">
      <ul className="flex min-w-max gap-1 border-b border-line">
        {TABS.map((t) => {
          const on = pathname === t.href;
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
