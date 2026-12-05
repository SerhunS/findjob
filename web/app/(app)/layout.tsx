import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/shell/app-shell";
import { getProfile, isOnboarded } from "@/lib/profile";
import { requireSession } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireSession();
  // Profili tamamlanmamış kullanıcı başlangıca gider. /admin muaf: ilk admin kurulumdan doğrudan oraya düşer.
  const path = (await headers()).get("x-pathname") ?? "";
  if (!path.startsWith("/admin") && !isOnboarded(await getProfile(user.id))) redirect("/baslangic");
  return (
    <AppShell user={{ name: user.name, email: user.email, role: (user as { role?: string }).role ?? "member" }}>{children}</AppShell>
  );
}
