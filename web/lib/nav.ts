import { Briefcase, Building2, ShieldCheck, Star, type LucideIcon } from "lucide-react";

export type NavItem = { label: string; short: string; href: string; icon: LucideIcon };

// Kenar çubuğu ve alt çubuk: üç iş akışı bölümü. Profil listede değil; kullanıcı adı /profil'e, dişli /profil/hesap'a gider.
export const NAV: NavItem[] = [
  { label: "İlanlar", short: "İlanlar", href: "/ilanlar", icon: Briefcase },
  { label: "Firmalar", short: "Firmalar", href: "/firmalar", icon: Building2 },
  { label: "İlgilendiklerim", short: "İlgilendiklerim", href: "/ilgilendiklerim", icon: Star },
];
// Yalnız admin için, küçük "YÖNETİM" grubunda.
export const ADMIN_NAV: NavItem[] = [{ label: "Admin", short: "Admin", href: "/admin/davetler", icon: ShieldCheck }];
export const PROFILE_HREF = "/profil";
export const SETTINGS_HREF = "/profil/hesap";

export function isActive(pathname: string, href: string) {
  // /admin/davetler etkin sayılsın: admin bölümü tek öğe.
  const base = href.startsWith("/admin") ? "/admin" : href;
  return pathname === base || pathname.startsWith(base + "/");
}
