import type { Metadata } from "next";
import { SearchX } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "İlan detayı" };

export default function IlanDetayPage() {
  return (
    <>
      <PageHeader no="01" section="İLANLAR" lead="İlan" title="detayı" />
      <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <EmptyState icon={<SearchX />} title="Bu ilan bulunamadı.">
          İlan kaldırılmış olabilir. <Link href="/ilanlar" className="underline underline-offset-4">İlanlara dön</Link>.
        </EmptyState>
      </div>
    </>
  );
}
