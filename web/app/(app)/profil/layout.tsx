import { PageHeader } from "@/components/page-header";
import { ProfileTabs } from "@/components/profile-tabs";

export default function ProfilLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PageHeader no="06" section="PROFİL" lead="Senin" title="profilin" />
      <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <ProfileTabs />
        {children}
      </div>
    </>
  );
}
