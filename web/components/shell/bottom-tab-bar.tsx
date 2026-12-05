"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV, PROFILE_NAV, isActive } from "@/lib/nav";
import { cn } from "@/lib/utils";

export function BottomTabBar() {
  const pathname = usePathname();
  return (
    <nav
      data-surface="ink"
      aria-label="Ana gezinme"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="grid grid-cols-4">
        {[...NAV, PROFILE_NAV].map(({ href, short, icon: Icon }) => {
          const on = isActive(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={on ? "page" : undefined}
                className={cn("relative flex h-16 min-w-12 flex-col items-center justify-center gap-1 text-[11px] text-fg-muted", on && "font-semibold text-fg")}
              >
                {on && <span aria-hidden="true" className="absolute inset-x-4 top-0 h-0.5 bg-accent" />}
                <Icon className="size-5" aria-hidden="true" />
                {short}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
