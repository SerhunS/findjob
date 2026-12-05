import type { Metadata } from "next";
import { SearchX } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Firma detayı" };

export default function FirmaDetayPage() {
  return (
    <>
      <PageHeader no="02" section="FİRMALAR" lead="Firma" title="detayı" />
      <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <EmptyState icon={<SearchX />} title="Bu firma bulunamadı.">
          <Link href="/firmalar" className="underline underline-offset-4">Firmalara dön</Link>.
        </EmptyState>
      </div>
    </>
  );
}
