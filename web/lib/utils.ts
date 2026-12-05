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

const DAY = 86_400_000;
/** "bugün", "dün", "3 gün önce", "2 hafta önce", "5 ay önce". */
export function ageTR(d: Date | string, now = new Date()): string {
  const days = Math.max(0, Math.floor((now.getTime() - new Date(d).getTime()) / DAY));
  if (days === 0) return "bugün";
  if (days === 1) return "dün";
  if (days < 7) return `${days} gün önce`;
  if (days < 30) return `${Math.floor(days / 7)} hafta önce`;
  if (days < 365) return `${Math.floor(days / 30)} ay önce`;
  return `${Math.floor(days / 365)} yıl önce`;
}

export const NEW_BADGE_DAYS = 7;
export const isNewJob = (firstSeenAt: Date | string, now = new Date()) => now.getTime() - new Date(firstSeenAt).getTime() < NEW_BADGE_DAYS * DAY;
