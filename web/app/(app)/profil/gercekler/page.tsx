import type { Metadata } from "next";
import { ListChecks } from "lucide-react";
import { EmptyState } from "@/components/empty-state";

export const metadata: Metadata = { title: "CV gerçekleri" };

export default function GerceklerPage() {
  return (
    <EmptyState icon={<ListChecks />} title="Henüz gerçek eklemedin.">
      CV ve mailler yalnızca buraya yazdığın deneyim, eğitim ve becerilerden üretilir.
    </EmptyState>
  );
}
