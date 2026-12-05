import type { Metadata } from "next";
import { FileText } from "lucide-react";
import { EmptyState } from "@/components/empty-state";

export const metadata: Metadata = { title: "Belgeler" };

export default function BelgelerPage() {
  return (
    <EmptyState icon={<FileText />} title="Henüz belge yok.">
      Yüklediğin PDF CV ve ilanlara özel hazırlanan paketler burada listelenir.
    </EmptyState>
  );
}
