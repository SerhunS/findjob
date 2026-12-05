import type { Metadata } from "next";
import { BadgeCheck } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { PrivacyHint } from "@/components/privacy-hint";

export const metadata: Metadata = { title: "Doğrulama" };

export default function DogrulamaPage() {
  return (
    <>
      <PageHeader no="03" section="DOĞRULAMA" lead="Kanıta bak," title="karar ver." meta="0 / 0">
        <PrivacyHint kind="shared" />
      </PageHeader>
      <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <EmptyState icon={<BadgeCheck />} title="Doğrulanacak firma kalmadı.">
          Onayladığın firmalar <Link href="/temas" className="underline underline-offset-4">Temas</Link> kuyruğuna girer.
        </EmptyState>
      </div>
    </>
  );
}
