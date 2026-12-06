import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ThemeSync } from "@/components/theme-switch";
import { AppShell } from "@/components/shell/app-shell";
import { getProfile, isOnboarded } from "@/lib/profile";
import { requireSession } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireSession();
  // Profili tamamlanmamış kullanıcı başlangıca gider. /admin muaf: ilk admin kurulumdan doğrudan oraya düşer.
  const path = (await headers()).get("x-pathname") ?? "";
  const prof = await getProfile(user.id);
  if (!path.startsWith("/admin") && !isOnboarded(prof)) redirect("/baslangic");
  return (
    <AppShell user={{ name: user.name, email: user.email, role: (user as { role?: string }).role ?? "member" }}>
      <ThemeSync saved={prof?.theme ?? null} />
      {children}
    </AppShell>
  );
}
