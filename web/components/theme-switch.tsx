"use client";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import * as React from "react";
import { cn } from "@/lib/utils";
import { saveTheme } from "./theme-actions";

export const THEME_KEY = "findjob-tema";
const noop = () => () => {};
const useMounted = () => React.useSyncExternalStore(noop, () => true, () => false);

/**
 * Güneş/ay düğmesi (üst çubuğun sağı). Koyudayken güneş (açığa geç), açıktayken ay gösterir.
 * `remote`: oturum açıksa seçim profile de yazılır.
 */
export function ThemeToggle({ className, remote = false }: { className?: string; remote?: boolean }) {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useMounted();
  const light = mounted && resolvedTheme === "light";
  const Icon = light ? Moon : Sun;
  return (
    <button
      type="button"
      aria-label={light ? "Koyu temaya geç" : "Açık temaya geç"}
      data-theme-toggle
      onClick={() => {
        const next = light ? "dark" : "light";
        setTheme(next);
        if (remote) void saveTheme(next);
      }}
      className={cn("grid size-9 shrink-0 place-items-center rounded-md text-fg-muted hover:bg-surface-2 hover:text-fg", className)}
    >
      <Icon className="size-[18px]" aria-hidden="true" />
    </button>
  );
}

/** Girişte: yerel seçim yoksa profildeki tercih uygulanır. */
export function ThemeSync({ saved }: { saved: string | null }) {
  const { setTheme } = useTheme();
  React.useEffect(() => {
    if ((saved === "light" || saved === "dark") && !localStorage.getItem(THEME_KEY)) setTheme(saved);
  }, [saved, setTheme]);
  return null;
}
