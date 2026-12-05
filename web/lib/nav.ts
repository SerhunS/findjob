import { BadgeCheck, Briefcase, Building2, CalendarCheck, Send, type LucideIcon } from "lucide-react";

export type NavItem = { n: string; label: string; short: string; href: string; icon: LucideIcon };

// D2 §1.3: 01–05 iş akışı; 06 Profil ayrı (üst menü / rayın alt bölümü)
export const NAV: NavItem[] = [
  { n: "01", label: "İlanlar", short: "İlanlar", href: "/ilanlar", icon: Briefcase },
  { n: "02", label: "Firmalar", short: "Firmalar", href: "/firmalar", icon: Building2 },
  { n: "03", label: "Doğrulama", short: "Doğrula", href: "/dogrulama", icon: BadgeCheck },
  { n: "04", label: "Temas", short: "Temas", href: "/temas", icon: Send },
  { n: "05", label: "Takip", short: "Takip", href: "/takip", icon: CalendarCheck },
];

export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}
