import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Yalnızca uygulama içi, tek eğik çizgiyle başlayan yolları kabul eder (açık yönlendirme önlemi). */
export function safeNext(p: string | null | undefined, fallback = "/ilanlar") {
  if (!p || !p.startsWith("/") || p.startsWith("//") || p.startsWith("/\\")) return fallback;
  return p;
}

export const dateTR = (d: Date | string) =>
  new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Istanbul" }).format(new Date(d));
