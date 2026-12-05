"use client";
import { useTheme } from "next-themes";
import { Toaster as Sonner, type ToasterProps } from "sonner";

export function Toaster(props: ToasterProps) {
  const { theme = "system" } = useTheme();
  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      style={{ "--normal-bg": "var(--surface)", "--normal-text": "var(--fg)", "--normal-border": "var(--line-strong)", "--border-radius": "2px" } as React.CSSProperties}
      {...props}
    />
  );
}
