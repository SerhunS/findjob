import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { AdminTabs } from "@/components/admin/admin-tabs";
import { Badge } from "@/components/ui/badge";
import { RoleSelect } from "@/components/admin/role-select";
import { UserRowActions } from "@/components/admin/user-row-actions";
import { PageHeader } from "@/components/page-header";
import { db } from "@/db";
import { studentVerification, user } from "@/db/schema";
import { MAX_USERS } from "@/lib/constants";
import { getSession } from "@/lib/session";
import { studentStatus } from "@/lib/student";
import { dateTR } from "@/lib/utils";

export const metadata: Metadata = { title: "Kullanıcılar" };
export const dynamic = "force-dynamic";

export default async function KullanicilarPage() {
  const me = (await getSession())?.user.id;
  const rows = await db.select({ id: user.id, name: user.name, email: user.email, role: user.role, createdAt: user.createdAt, studentAt: studentVerification.verifiedAt }).from(user).leftJoin(studentVerification, eq(studentVerification.userId, user.id)).orderBy(desc(user.createdAt));
  return (
    <>
      <PageHeader section="ADMİN" lead="Kayıtlı" title="kullanıcılar" meta={`${rows.length}/${MAX_USERS} kullanıcı`} />
      <div className="mx-auto grid max-w-5xl min-w-0 grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:px-8">
        <AdminTabs />
        <p className="text-sm text-fg-muted">Kayıtlı herkes burada listelenir. Rol: &quot;admin&quot; bu yönetim sayfalarını görür, &quot;üye&quot; yalnızca uygulamayı kullanır. Kendi rolünü değiştiremezsin; kullanıcı silinince oyları anonim kalır, kişisel verileri silinir.</p>
        <div className="relative overflow-x-auto border border-line">
          <table className="w-full min-w-[44rem] text-left text-sm">
            <thead className="border-b border-line-strong bg-surface-2 text-fg-muted">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">Ad</th>
                <th scope="col" className="px-3 py-2 font-medium">E-posta</th>
                <th scope="col" className="px-3 py-2 font-medium">Rol</th>
                <th scope="col" className="px-3 py-2 font-medium">Katılma</th>
                <th scope="col" className="px-3 py-2 font-medium">İşlem</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => (
                <tr key={u.id} className="border-b border-line last:border-0">
                  <td className="break-words px-3 py-3">{u.name}</td>
                  <td className="break-all px-3 py-3 text-fg-muted">{u.email}</td>
                  <td className="px-3 py-3"><span className="flex items-center gap-1"><RoleSelect id={u.id} label={u.name} role={u.role === "admin" ? "admin" : "member"} disabled={u.id === me} />{studentStatus(u.studentAt) === "verified" && <Badge variant="ok">Öğrenci</Badge>}</span></td>
                  <td className="px-3 py-3 tabular text-fg-muted">{dateTR(u.createdAt)}</td>
                  <td className="px-3 py-3"><UserRowActions id={u.id} label={u.name} canDelete={u.role !== "admin" && u.id !== me} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-fg-muted">Şifreler şifrelenmiş (geri çözülemez) saklanır; kimse göremez. Şifresini unutan kişiye yenileme linki üretip ilet.</p>
      </div>
    </>
  );
}
