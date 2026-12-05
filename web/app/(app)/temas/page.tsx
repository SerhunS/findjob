import type { Metadata } from "next";
import { Send } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { SubTabs } from "@/components/sub-tabs";

export const metadata: Metadata = { title: "Temas" };

const TABS = [
  { key: "hepsi", label: "Hepsi" },
  { key: "mail", label: "Mail" },
  { key: "form", label: "Form" },
  { key: "linkedin", label: "LinkedIn" },
];

export default async function TemasPage({ searchParams }: { searchParams: Promise<{ kanal?: string }> }) {
  const { kanal } = await searchParams;
  const active = TABS.some((t) => t.key === kanal) ? kanal! : "hepsi";
  return (
    <>
      <PageHeader no="04" section="TEMAS" lead="Hazır" title="temaslar" meta="0 firma hazır" />
      <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <SubTabs tabs={TABS} active={active} base="/temas" param="kanal" label="Temas kanalları" />
        <EmptyState icon={<Send />} title="Temas için hazır firma yok.">
          Önce <Link href="/dogrulama" className="underline underline-offset-4">doğrulama</Link> kuyruğundan firma onayla.
        </EmptyState>
      </div>
    </>
  );
}
