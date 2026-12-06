"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV, PROFILE_HREF, isActive } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { Avatar } from "./avatar";

export function BottomTabBar({ name }: { name: string }) {
  const pathname = usePathname();
  const cls = "relative flex h-16 min-w-12 flex-col items-center justify-center gap-1 text-[11px] text-fg-muted hover:text-accent-text";
  const profileOn = isActive(pathname, PROFILE_HREF);
  return (
    <nav aria-label="Ana gezinme" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className="grid grid-cols-4">
        {NAV.map(({ href, short, icon: Icon }) => {
          const on = isActive(pathname, href);
          return (
            <li key={href}>
              <Link href={href} aria-current={on ? "page" : undefined} className={cn(cls, on && "font-medium text-fg")}>
                {on && <span aria-hidden="true" className="absolute inset-x-5 top-0 h-0.5 rounded-full bg-accent" />}
                <Icon className="size-5" aria-hidden="true" />
                {short}
              </Link>
            </li>
          );
        })}
        <li>
          <Link href={PROFILE_HREF} aria-current={profileOn ? "page" : undefined} className={cn(cls, profileOn && "font-medium text-fg")}>
            {profileOn && <span aria-hidden="true" className="absolute inset-x-5 top-0 h-0.5 rounded-full bg-accent" />}
            <Avatar name={name} className={cn("size-5 text-[9px]", profileOn && "border-accent")} />
            Profil
          </Link>
        </li>
      </ul>
    </nav>
  );
}
