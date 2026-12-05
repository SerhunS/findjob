import type { Metadata } from "next";
import { CalendarCheck } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { PrivacyHint } from "@/components/privacy-hint";
import { SubTabs } from "@/components/sub-tabs";

export const metadata: Metadata = { title: "Takip" };

const TABS = [
  { key: "bugun", label: "Bugün" },
  { key: "tumu", label: "Tümü" },
  { key: "rapor", label: "Rapor" },
];
const EMPTY: Record<string, string> = {
  bugun: "Bugün takip edilecek bir şey yok.",
  tumu: "Henüz başvuru ya da temas kaydın yok.",
  rapor: "Rapor için henüz veri yok.",
};

export default async function TakipPage({ searchParams }: { searchParams: Promise<{ sekme?: string }> }) {
  const { sekme } = await searchParams;
  const active = TABS.some((t) => t.key === sekme) ? sekme! : "bugun";
  return (
    <>
      <PageHeader no="05" section="TAKİP" lead="Takip ve" title="rapor">
        <PrivacyHint kind="personal" />
      </PageHeader>
      <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <SubTabs tabs={TABS} active={active} base="/takip" label="Takip bölümleri" />
        {active === "rapor" && (
          <dl className="grid grid-cols-2 gap-px border border-line bg-line md:grid-cols-4">
            {["Başvuru", "Temas", "Yanıt", "Mülakat"].map((k) => (
              <div key={k} className="bg-surface p-4">
                <dt className="text-sm text-fg-muted">{k}</dt>
                <dd className="font-mono text-3xl font-semibold tabular">0</dd>
              </div>
            ))}
          </dl>
        )}
        <EmptyState icon={<CalendarCheck />} title={EMPTY[active]} />
      </div>
    </>
  );
}
