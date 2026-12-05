import type { Metadata } from "next";
import { Building2 } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { SubTabs } from "@/components/sub-tabs";

export const metadata: Metadata = { title: "Firmalar" };

const TABS = [
  { key: "ilanli", label: "İlanı olanlar" },
  { key: "hedef", label: "Hedef firmalar" },
];

export default async function FirmalarPage({ searchParams }: { searchParams: Promise<{ sekme?: string }> }) {
  const { sekme } = await searchParams;
  const active = TABS.some((t) => t.key === sekme) ? sekme! : "ilanli";
  return (
    <>
      <PageHeader no="02" section="FİRMALAR" lead="Hedef" title="firmalar" meta="0 firma" />
      <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <SubTabs tabs={TABS} active={active} base="/firmalar" label="Firma listeleri" />
        <EmptyState icon={<Building2 />} title={active === "ilanli" ? "Bu sekmede firma yok." : "Hedef firma yok."}>
          Firma havuzu henüz dolmadı; ilk tarama sonrası görünür.
        </EmptyState>
      </div>
    </>
  );
}
