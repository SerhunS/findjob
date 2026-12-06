import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { PageHeader } from "@/components/page-header";
import { PricingPlans } from "@/components/pricing-plans";
import { StudentVerify } from "@/components/student-verify";
import { Badge } from "@/components/ui/badge";
import { db } from "@/db";
import { studentVerification as sv } from "@/db/schema";
import { requireSession } from "@/lib/session";
import { expiresOn, studentStatus } from "@/lib/student";
import { dateTR } from "@/lib/utils";

export const metadata: Metadata = { title: "Üyelik" };
export const dynamic = "force-dynamic";

export default async function UyelikPage() {
  const { user } = await requireSession();
  const [row] = await db.select().from(sv).where(eq(sv.userId, user.id));
  const status = studentStatus(row?.verifiedAt);
  const pending = !!row?.codeHash && !!row.expiresAt && row.expiresAt > new Date();
  return (
    <>
      <PageHeader lead="Üyelik" title="planları" meta="Ücretsiz plan" />
      <div className="mx-auto grid max-w-5xl gap-10 px-4 py-6 sm:px-6 lg:px-8">
        <PricingPlans />
        <section id="ogrenci" aria-labelledby="h-ogrenci" className="grid scroll-mt-6 gap-4 border-t border-line pt-8">
          <h2 id="h-ogrenci" className="text-lg font-semibold">Öğrenci doğrulaması</h2>
          {status === "verified" && row?.verifiedAt ? (
            <div className="grid gap-2">
              <p><Badge variant="ok">Öğrenci doğrulandı · {row.email} · {dateTR(row.verifiedAt)}</Badge></p>
              <p className="text-sm text-fg-muted">Yenileme: {dateTR(expiresOn(row.verifiedAt))}</p>
            </div>
          ) : (
            <>
              <p className="max-w-xl text-sm text-fg-muted">
                Öğrenci planı için okul e-postanı (.edu.tr) doğrula. Adresine 6 haneli bir kod göndeririz; kod 15 dk geçerlidir. Doğrulama 1 yıl sürer.
              </p>
              {status === "expired" && row?.verifiedAt && <p className="text-sm text-warn">Öğrenci doğrulamanın süresi {dateTR(expiresOn(row.verifiedAt))} tarihinde doldu. Yenilemek için yeni kod iste.</p>}
              <StudentVerify defaultEmail={row?.email ?? ""} pending={pending} />
            </>
          )}
        </section>
      </div>
    </>
  );
}
