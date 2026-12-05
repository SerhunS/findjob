import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Wordmark } from "@/components/wordmark";

export default function NotFound() {
  return (
    <div data-surface="ink" className="grid min-h-dvh place-content-center gap-6 bg-bg px-6 text-fg">
      <Wordmark />
      <p className="display-l text-fg-subtle" aria-hidden="true">404</p>
      <h1 className="text-2xl font-semibold">Aradığın sayfa bulunamadı.</h1>
      <p className="max-w-prose text-fg-muted">Adres yanlış yazılmış ya da sayfa kaldırılmış olabilir.</p>
      <Link href="/ilanlar" className={buttonVariants({ size: "lg", className: "w-fit" })}>İlanlara dön</Link>
    </div>
  );
}
