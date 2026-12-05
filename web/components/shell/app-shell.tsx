import { SkipLink } from "@/components/skip-link";
import { BottomTabBar } from "./bottom-tab-bar";
import { SideRail } from "./side-rail";
import { TopBar } from "./top-bar";

export function AppShell({ user, children }: { user: { name: string; email: string; role: string }; children: React.ReactNode }) {
  const admin = user.role === "admin";
  return (
    <div className="min-h-dvh md:pl-16 lg:pl-[232px]">
      <SkipLink />
      <SideRail name={user.name} admin={admin} />
      <TopBar name={user.name} email={user.email} admin={admin} />
      <main id="ana-icerik" tabIndex={-1} className="pb-[calc(5rem+env(safe-area-inset-bottom))] outline-none md:pb-12">
        {children}
      </main>
      <BottomTabBar name={user.name} />
    </div>
  );
}
