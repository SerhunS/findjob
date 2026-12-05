import type { Metadata } from "next";
import { SlidersHorizontal } from "lucide-react";
import { EmptyState } from "@/components/empty-state";

export const metadata: Metadata = { title: "Arama profili" };

export default function AramaPage() {
  return (
    <EmptyState icon={<SlidersHorizontal />} title="Arama profilin henüz boş.">
      Hedef rol, konum ve anahtar kelimelerini girdiğinde ilanlar buna göre puanlanır.
    </EmptyState>
  );
}
