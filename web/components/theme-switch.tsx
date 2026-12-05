"use client";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import * as React from "react";
import { cn } from "@/lib/utils";

const OPTIONS = [
  { value: "system", label: "Sistem teması", icon: Monitor },
  { value: "light", label: "Açık tema", icon: Sun },
  { value: "dark", label: "Karanlık tema", icon: Moon },
] as const;

const noop = () => () => {};
function useMounted() {
  return React.useSyncExternalStore(noop, () => true, () => false);
}

/** Üç seçenekli tema anahtarı (sistem / açık / karanlık). */
export function ThemeSwitch({ className }: { className?: string }) {
  const { theme = "system", setTheme } = useTheme();
  const mounted = useMounted();
  return (
    <div role="group" aria-label="Tema" className={cn("inline-flex rounded-sm border border-line-strong p-0.5", className)}>
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const on = mounted && theme === value;
        return (
          <button
            key={value}
            type="button"
            aria-label={label}
            aria-pressed={on}
            onClick={() => setTheme(value)}
            className={cn(
              "grid size-9 place-items-center rounded-[1px] text-fg-muted transition-[color,background-color] hover:text-fg",
              on && "bg-fg text-bg hover:text-bg",
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}

/** Tek düğme: sistem → açık → karanlık döngüsü (dar üst çubuklar için). */
export function ThemeCycle({ className }: { className?: string }) {
  const { theme = "system", setTheme } = useTheme();
  const mounted = useMounted();
  const idx = Math.max(0, OPTIONS.findIndex((o) => o.value === theme));
  const cur = OPTIONS[mounted ? idx : 0];
  const next = OPTIONS[(idx + 1) % OPTIONS.length];
  const Icon = cur.icon;
  return (
    <button
      type="button"
      onClick={() => setTheme(next.value)}
      aria-label={`${cur.label} seçili. ${next.label} için dokun`}
      className={cn("grid size-11 place-items-center rounded-sm text-fg hover:bg-surface-2", className)}
    >
      <Icon className="size-5" aria-hidden="true" />
    </button>
  );
}
