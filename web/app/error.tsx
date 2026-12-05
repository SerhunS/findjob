"use client";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div data-surface="ink" className="grid min-h-dvh place-content-center gap-6 bg-bg px-6 text-fg">
      <h1 className="display-l">Bir şeyler ters gitti.</h1>
      <p className="max-w-prose text-fg-muted">Sayfa yüklenemedi. Yeniden deneyebilirsin; sorun sürerse admin&apos;e haber ver.</p>
      <div className="flex flex-wrap gap-3">
        <Button size="lg" onClick={reset}>Yeniden dene</Button>
        <Link href="/ilanlar" className={buttonVariants({ size: "lg", variant: "outline" })}>İlanlara dön</Link>
      </div>
    </div>
  );
}
