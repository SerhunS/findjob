import { Briefcase, Building2, Star, User, type LucideIcon } from "lucide-react";

export type NavItem = { n: string; label: string; short: string; href: string; icon: LucideIcon };

// Üç iş akışı bölümü + Profil (kenar rayda ayrı bölüm, alt çubukta dördüncü sekme).
export const NAV: NavItem[] = [
  { n: "01", label: "İlanlar", short: "İlanlar", href: "/ilanlar", icon: Briefcase },
  { n: "02", label: "Firmalar", short: "Firmalar", href: "/firmalar", icon: Building2 },
  { n: "03", label: "İlgilendiklerim", short: "İlgilendiklerim", href: "/ilgilendiklerim", icon: Star },
];
export const PROFILE_NAV: NavItem = { n: "04", label: "Profil", short: "Profil", href: "/profil", icon: User };

export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}
