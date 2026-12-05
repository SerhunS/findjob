import Link from "next/link";
import { cn } from "@/lib/utils";

export type SubTab = { key: string; label: string };

/** URL ile eşzamanlı sekmeler (?sekme=...). Yatay kaydırılabilir. */
export function SubTabs({ tabs, active, base, param = "sekme", label }: { tabs: SubTab[]; active: string; base: string; param?: string; label: string }) {
  return (
    <nav aria-label={label} className="-mx-4 overflow-x-auto overscroll-x-contain px-4 sm:mx-0 sm:px-0">
      <ul className="flex min-w-max gap-1 border-b border-line">
        {tabs.map((t, i) => {
          const on = t.key === active;
          const href = i === 0 ? base : `${base}?${param}=${t.key}`;
          return (
            <li key={t.key}>
              <Link
                href={href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "-mb-px inline-flex min-h-11 items-center border-b-2 px-3 text-sm",
                  on ? "border-accent font-semibold text-fg" : "border-transparent text-fg-muted hover:text-fg",
                )}
              >
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
