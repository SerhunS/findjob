"use client";
import { ThemeProvider as NextThemes, useTheme } from "next-themes";
import * as React from "react";

/** Çözülen tema değişince html'e kısa süre .theme-switching ekler (globals.css: tüm yüzeyler 220 ms geçer). İlk yüklemede eklenmez. */
function ThemeTransition() {
  const { resolvedTheme } = useTheme();
  const prev = React.useRef(resolvedTheme);
  React.useEffect(() => {
    const before = prev.current;
    prev.current = resolvedTheme;
    if (!before || before === resolvedTheme) return; // ilk çözümleme (undefined → tema) geçiş değildir
    const root = document.documentElement;
    root.classList.add("theme-switching");
    const t = window.setTimeout(() => root.classList.remove("theme-switching"), 400);
    return () => window.clearTimeout(t);
  }, [resolvedTheme]);
  return null;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemes attribute="class" defaultTheme="dark" forcedTheme="dark" enableSystem={false} storageKey="findjob-tema">
      <ThemeTransition />
      {children}
    </NextThemes>
  );
}
