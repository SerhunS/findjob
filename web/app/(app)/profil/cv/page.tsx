import type { Metadata } from "next";
import { Download, FileText } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { CvPreview } from "@/components/profile/cv-preview";
import { Button } from "@/components/ui/button";
import { generalCv } from "@/lib/job-cv";
import { requireSession } from "@/lib/session";

export const metadata: Metadata = { title: "Genel CV" };

/** Her üyenin genel CV'si: gerçeklerinden ve kendi sıralamasından otomatik çıkar. İlana özel CV bundan ayrıdır ve bunu değiştirmez. */
export default async function GenelCvPage() {
  const { user } = await requireSession();
  const g = await generalCv(user.id);
  if (!g)
    return (
      <EmptyState icon={<FileText />} title="Genel CV'n henüz boş.">
        <Link href="/profil/gercekler" className="link">Gerçekler</Link> bölümüne kayıt ekleyince CV’n burada kendiliğinden oluşur.
      </EmptyState>
    );
  return (
    <div className="grid max-w-3xl gap-4">
      <p className="text-sm text-fg-muted">Gerçeklerinden ve belirlediğin sıradan otomatik oluşur. Düzenlemek için <Link href="/profil/gercekler" className="link">Gerçekler</Link>. İlana uygun CV’yi ilan sayfasından hazırlarsın; o ayrı kaydedilir, bunu değiştirmez.</p>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline" size="sm"><a href="/api/cv?f=pdf" download><Download aria-hidden="true" />PDF indir</a></Button>
        <Button asChild variant="outline" size="sm"><a href="/api/cv?f=docx" download><Download aria-hidden="true" />Word indir</a></Button>
      </div>
      <CvPreview cv={g.cv} />
    </div>
  );
}
