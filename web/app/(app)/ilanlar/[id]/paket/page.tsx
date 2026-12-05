import type { Metadata } from "next";
import { FileText } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { SubTabs } from "@/components/sub-tabs";

export const metadata: Metadata = { title: "Paket" };

const TABS = [
  { key: "cv", label: "CV" },
  { key: "on-yazi", label: "Ön yazı" },
  { key: "mulakat", label: "Mülakat notu" },
];

export default async function PaketPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ sekme?: string }> }) {
  const [{ id }, { sekme }] = await Promise.all([params, searchParams]);
  const active = TABS.some((t) => t.key === sekme) ? sekme! : "cv";
  return (
    <>
      <PageHeader no="01" section="İLANLAR" lead="İlana özel" title="paket" />
      <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <SubTabs tabs={TABS} active={active} base={`/ilanlar/${encodeURIComponent(id)}/paket`} label="Paket bölümleri" />
        <EmptyState icon={<FileText />} title="Bu ilan için henüz paket hazırlanmadı.">
          Paket, profilindeki gerçeklerden üretilir. <Link href="/ilanlar" className="underline underline-offset-4">İlanlara dön</Link>.
        </EmptyState>
      </div>
    </>
  );
}
