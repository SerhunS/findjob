"use client";
import { LogOut, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Wordmark } from "@/components/wordmark";
import { ADMIN_NAV, NAV, PROFILE_HREF, SETTINGS_HREF, isActive, type NavItem } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { Avatar } from "./avatar";
import { useSignOut } from "./sign-out";

// Kenar çubuğu öğesi: 34 px satır, solda küçük simge. Hover: yeşil metin/simge + yeşil tonlu hap; etkin: yeşil çizgi + açık hap.
function RailLink({ href, label, icon: Icon }: Pick<NavItem, "href" | "label" | "icon">) {
  const pathname = usePathname();
  const on = isActive(pathname, href);
  return (
    <Link
      href={href}
      aria-label={label}
      aria-current={on ? "page" : undefined}
      data-nav-item
      className={cn(
        "group relative flex h-[34px] items-center gap-2.5 rounded-md px-2.5 text-[13px] text-rail-muted hover:bg-rail-hover hover:text-rail-hover-fg max-lg:justify-center max-lg:px-0",
        on && "bg-rail-active font-medium text-rail-fg",
      )}
    >
      {on && <span aria-hidden="true" className="absolute inset-y-2 -left-2 w-0.5 rounded-full bg-accent max-lg:-left-1.5" />}
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      <span className="max-lg:sr-only">{label}</span>
    </Link>
  );
}

const iconBtn = "grid size-8 shrink-0 place-items-center rounded-md text-rail-muted hover:bg-rail-active hover:text-rail-fg";

export function SideRail({ name, admin }: { name: string; admin: boolean }) {
  const signOut = useSignOut();
  const pathname = usePathname();
  const profileOn = pathname === PROFILE_HREF || (pathname.startsWith(PROFILE_HREF + "/") && pathname !== SETTINGS_HREF);
  return (
    <aside aria-label="Ana gezinme" className="fixed inset-y-0 left-0 z-30 hidden w-16 flex-col border-r border-rail-line bg-rail md:flex lg:w-[232px]">
      <div className="flex h-14 items-center px-4 max-lg:justify-center max-lg:px-0">
        <Wordmark className="text-rail-fg max-lg:hidden" />
        <Link href="/" aria-label="findjob ana sayfa" className="font-display text-xl font-extrabold text-rail-fg lg:hidden" translate="no">
          f<span className="text-accent">.</span>
        </Link>
      </div>
      <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-2 py-2 max-lg:px-1.5" aria-label="Bölümler">
        {NAV.map((i) => (
          <RailLink key={i.href} href={i.href} label={i.label} icon={i.icon} />
        ))}
        {admin && (
          <>
            <p className="mb-1 mt-5 px-2.5 font-mono text-[11px] font-medium uppercase tracking-wider text-rail-muted max-lg:sr-only">Yönetim</p>
            <div className="hidden max-lg:my-3 max-lg:block max-lg:border-t max-lg:border-rail-line" role="presentation" />
            {ADMIN_NAV.map((i) => (
              <RailLink key={i.href} href={i.href} label={i.label} icon={i.icon} />
            ))}
          </>
        )}
      </nav>
      <div className="flex items-center gap-1 border-t border-rail-line p-2 max-lg:flex-col">
        <Link
          href={PROFILE_HREF}
          aria-current={profileOn ? "page" : undefined}
          data-account-link
          className={cn("flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 text-[13px] text-rail-fg hover:bg-rail-active max-lg:flex-none max-lg:px-1.5", profileOn && "bg-rail-active")}
        >
          <Avatar name={name} className="border-rail-line bg-rail-active text-rail-fg" />
          <span className="truncate max-lg:sr-only">{name}</span>
        </Link>
        <Link href={SETTINGS_HREF} aria-label="Ayarlar" className={iconBtn}>
          <Settings className="size-4" aria-hidden="true" />
        </Link>
        <button type="button" onClick={signOut} aria-label="Çıkış yap" className={iconBtn}>
          <LogOut className="size-4" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
