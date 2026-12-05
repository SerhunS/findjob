import type { Metadata } from "next";
import Link from "next/link";
import { JobAddForm } from "@/components/job-add-form";
import { PageHeader } from "@/components/page-header";
import { requireSession } from "@/lib/session";

export const metadata: Metadata = { title: "İlan ekle" };

export default async function IlanEklePage() {
  await requireSession();
  return (
    <>
      <PageHeader no="01" section="İLANLAR" lead="LinkedIn ilanı" title="ekle" />
      <div className="mx-auto grid max-w-3xl gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <p className="text-sm text-fg-muted">
          Gördüğün bir ilanı (LinkedIn ya da başka bir site) listeye ekle. LinkedIn sayfayı çoğu zaman sunucuya açmaz; en güvenlisi ilan metnini kopyalayıp yapıştırmaktır.{" "}
          <Link href="/ilanlar" className="underline underline-offset-4">İlanlara dön</Link>
        </p>
        <JobAddForm />
      </div>
    </>
  );
}
