import Link from "next/link";
import { cn } from "@/lib/utils";

/** Firma adı satırı: 6 px yeşil nokta (dekoratif) + firma sayfasına bağlantı (hover'da altı çizili). */
export function CompanyLine({ name, id, className }: { name: string; id?: string | null; className?: string }) {
  return (
    <p className={cn("flex items-center gap-2", className)}>
      <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-accent" />
      {id ? (
        <Link href={`/firmalar/${encodeURIComponent(id)}`} className="text-accent-text underline-offset-4 hover:underline">
          {name}
        </Link>
      ) : (
        <span className="text-accent-text">{name}</span>
      )}
    </p>
  );
}
