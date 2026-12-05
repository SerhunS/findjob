import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Hata" };

export default function HataPage() {
  return (
    <div data-surface="ink" className="grid min-h-dvh place-content-center gap-6 bg-bg px-6 text-fg">
      <h1 className="display-l">Bir şeyler ters gitti.</h1>
      <p className="max-w-prose text-fg-muted">Beklenmeyen bir hata oluştu. Biraz sonra yeniden dene.</p>
      <Link href="/" className={buttonVariants({ size: "lg", className: "w-fit" })}>Ana sayfaya dön</Link>
    </div>
  );
}
