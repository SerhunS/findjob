import type { Metadata } from "next";
import { Ticket } from "lucide-react";
import { AdminTabs } from "@/components/admin/admin-tabs";
import { InviteGenerator } from "@/components/admin/invite-generator";
import { InviteRowActions } from "@/components/admin/invite-row-actions";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { MAX_USERS } from "@/lib/constants";
import { countUsers, listInvites, type InviteStatus } from "@/lib/invites";
import { dateTR } from "@/lib/utils";

export const metadata: Metadata = { title: "Davetler" };
export const dynamic = "force-dynamic";

const STATUS: Record<InviteStatus, { label: string; variant: "muted" | "ok" | "warn" | "default" }> = {
  pending: { label: "Bekliyor", variant: "default" },
  used: { label: "Kullanıldı", variant: "ok" },
  expired: { label: "Süresi doldu", variant: "warn" },
  revoked: { label: "İptal", variant: "muted" },
};

export default async function DavetlerPage() {
  const [users, invites] = await Promise.all([countUsers(), listInvites()]);
  const full = users >= MAX_USERS;
  return (
    <>
      <PageHeader section="ADMİN" lead="Davet" title="linkleri" meta={`${users}/${MAX_USERS} kullanıcı`} />
      <div className="mx-auto grid max-w-5xl min-w-0 gap-8 px-4 py-6 sm:px-6 lg:px-8">
        <AdminTabs />
        <p className="text-sm text-fg-muted">Siteye yalnızca davet linkiyle kayıt olunur. Her link tek kişilik, 7 gün geçerli ve tek kullanımlıktır; kullanıcı sayısı sınıra ulaşınca yeni link üretilemez. Kullanılmış linkler bir daha açılmaz, süresi dolan ya da iptal edilenler listede ayrı etiketlenir.</p>
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className="grid min-w-0 gap-6">
            <div className="grid gap-2 border border-line bg-surface p-4 sm:p-5">
              <p className="text-sm text-fg-muted">Kullanıcı sayacı</p>
              <p className="font-mono text-3xl font-semibold tabular" aria-label={`${MAX_USERS} kullanıcıdan ${users} kullanılıyor`} data-testid="kullanici-sayaci">
                {users}/{MAX_USERS} <span className="font-sans text-base font-normal text-fg-muted">kullanıcı</span>
              </p>
              <div className="h-1 bg-surface-2" aria-hidden="true"><div className="h-full bg-fg" style={{ width: `${(users / MAX_USERS) * 100}%` }} /></div>
            </div>
            <InviteGenerator full={full} />
          </div>
          <section aria-labelledby="liste" className="min-w-0">
            <h2 id="liste" className="mb-3 text-lg font-semibold">Davetler</h2>
            {invites.length === 0 ? (
              <EmptyState icon={<Ticket />} title="Henüz davet yok.">İlk linki üret.</EmptyState>
            ) : (
              <div className="relative overflow-x-auto border border-line">
                <table className="w-full min-w-[34rem] text-left text-sm">
                  <thead className="border-b border-line-strong bg-surface-2 text-fg-muted">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">Davet</th>
                      <th scope="col" className="px-3 py-2 font-medium">Durum</th>
                      <th scope="col" className="px-3 py-2 font-medium">Son geçerlilik</th>
                      <th scope="col" className="px-3 py-2 font-medium">İşlem</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invites.map((i) => {
                      const st = STATUS[i.status];
                      const label = i.note || `${dateTR(i.createdAt)} daveti`;
                      return (
                        <tr key={i.id} className="border-b border-line align-top last:border-0" data-status={i.status}>
                          <td className="min-w-0 px-3 py-3">
                            <p className="break-words font-medium">{i.note || "Notsuz davet"}</p>
                            <p className="text-fg-muted">{dateTR(i.createdAt)}</p>
                          </td>
                          <td className="px-3 py-3">
                            <Badge variant={st.variant}>{st.label}</Badge>
                            {i.status === "used" && i.usedByName && <p className="mt-1 break-words text-fg-muted">{i.usedByName}</p>}
                          </td>
                          <td className="px-3 py-3 tabular text-fg-muted">{dateTR(i.expiresAt)}</td>
                          <td className="px-3 py-3">{i.status === "pending" ? <InviteRowActions id={i.id} code={i.code} label={label} /> : <span className="text-fg-muted">—</span>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
