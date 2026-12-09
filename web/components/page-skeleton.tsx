import { Skeleton } from "@/components/ui/skeleton";

// Yükleme iskeleti: sayfa başlığı + (isteğe bağlı) filtre kutusu + kart listesi. Yalnız token renkleri; hareket azaltma tercihinde animasyon yok.
const bar = "motion-safe:animate-pulse";

export function PageSkeleton({ filter = true, rows = 5 }: { filter?: boolean; rows?: number }) {
  return (
    <div role="status" aria-busy="true" data-testid="page-skeleton">
      <span className="sr-only">Yükleniyor…</span>
      <div aria-hidden="true">
        <div className="border-b border-line">
          <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <Skeleton className={`h-5 w-40 ${bar}`} />
            <Skeleton className={`h-4 w-24 ${bar}`} />
          </div>
        </div>
        <div className="mx-auto grid max-w-5xl gap-4 px-4 py-6 sm:px-6 lg:px-8">
          {filter && (
            <div className="grid gap-3 rounded-lg border border-line bg-surface p-4">
              <Skeleton className={`h-9 w-full bg-surface-2 ${bar}`} />
              <div className="flex gap-2">
                <Skeleton className={`h-7 w-24 bg-surface-2 ${bar}`} />
                <Skeleton className={`h-7 w-24 bg-surface-2 ${bar}`} />
                <Skeleton className={`h-7 w-24 bg-surface-2 ${bar}`} />
              </div>
            </div>
          )}
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="grid gap-2 rounded-lg border border-line bg-surface p-4">
              <Skeleton className={`h-5 w-2/3 bg-surface-2 ${bar}`} />
              <Skeleton className={`h-4 w-1/3 bg-surface-2 ${bar}`} />
              <Skeleton className={`h-4 w-full bg-surface-2 ${bar}`} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
