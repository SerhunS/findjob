import type { Metadata } from "next";
import { Briefcase } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { SubTabs } from "@/components/sub-tabs";

export const metadata: Metadata = { title: "İlanlar" };

const TABS = [
  { key: "yeni", label: "Yeni" },
  { key: "tumu", label: "Tümü" },
  { key: "paket", label: "Paket hazır" },
  { key: "basvurulan", label: "Başvurulan" },
  { key: "gizlenen", label: "Gizlenen" },
];

const EMPTY: Record<string, string> = {
  yeni: "Yeni ilan kalmadı. Hepsine baktın.",
  tumu: "Henüz ilan yok.",
  paket: "Paketi hazır ilan yok.",
  basvurulan: "Başvurduğun ilan yok.",
  gizlenen: "Gizlediğin ilan yok.",
};

export default async function IlanlarPage({ searchParams }: { searchParams: Promise<{ sekme?: string }> }) {
  const { sekme } = await searchParams;
  const active = TABS.some((t) => t.key === sekme) ? sekme! : "yeni";
  return (
    <>
      <PageHeader no="01" section="İLANLAR" lead="Sana uygun" title="ilanlar" meta="0 ilan" />
      <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <SubTabs tabs={TABS} active={active} base="/ilanlar" label="İlan listeleri" />
        <EmptyState icon={<Briefcase />} title={EMPTY[active]}>
          İlk tarama genelde gece çalışır. İlanlar geldiğinde puanlarıyla birlikte burada listelenir.
        </EmptyState>
      </div>
    </>
  );
}
