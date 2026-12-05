import type { Metadata } from "next";
import { SearchX } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Temas hazırla" };

export default function TemasDetayPage() {
  return (
    <>
      <PageHeader no="04" section="TEMAS" lead="Temas" title="hazırla" />
      <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <EmptyState icon={<SearchX />} title="Bu firma için temas hazırlanamıyor.">
          Firma bulunamadı ya da henüz doğrulanmadı. <Link href="/temas" className="underline underline-offset-4">Temas listesine dön</Link>.
        </EmptyState>
      </div>
    </>
  );
}
