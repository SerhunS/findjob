"use server";
import { and, eq, isNotNull } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { vote } from "@/db/schema";
import { getSession, isAdmin } from "@/lib/session";
import { verifyCompany, verifyJob } from "@/lib/verify";

type Target = "job" | "company";
const TARGETS: Target[] = ["job", "company"];
const VALUES = ["ok", "wrong", "not_for_me"];

const refresh = () => {
  revalidatePath("/ilanlar");
  revalidatePath("/ilanlar/[id]", "page");
  revalidatePath("/firmalar");
  revalidatePath("/firmalar/[id]", "page");
};

/** Doğrulamayı çalıştırır. Yönetici dışında 24 saat içinde tekrar çalışmaz (önbellekteki kanıt gösterilir). */
export async function runVerify(type: Target, id: string): Promise<{ msg: string }> {
  const s = await getSession();
  if (!s) throw new Error("Oturum yok");
  if (!TARGETS.includes(type)) throw new Error("Geçersiz hedef");
  const opts = { force: isAdmin(s) };
  const r = type === "job" ? await verifyJob(id, opts) : await verifyCompany(id, opts);
  refresh();
  if (!r) return { msg: "Kayıt bulunamadı." };
  if (r.cached) return { msg: "Son 24 saatte doğrulandı; kayıtlı kanıtlar gösteriliyor." };
  return { msg: r.found ? `${r.found} kanıt bulundu.` : "Yeni kanıt bulunamadı." };
}

/** Oy: ok/wrong ortak havuza girer, not_for_me yalnızca oy verenin ilan listesini etkiler. Kullanıcı başına hedef başına tek oy; aynı düğmeye tekrar basmak oyu geri alır. */
export async function castVote(type: Target, id: string, value: string) {
  const s = await getSession();
  if (!s) throw new Error("Oturum yok");
  if (!TARGETS.includes(type) || !VALUES.includes(value)) throw new Error("Geçersiz oy");
  const userId = s.user.id;
  const [cur] = await db.select({ value: vote.value }).from(vote).where(and(eq(vote.userId, userId), eq(vote.targetType, type), eq(vote.targetId, id)));
  if (cur?.value === value) await db.delete(vote).where(and(eq(vote.userId, userId), eq(vote.targetType, type), eq(vote.targetId, id)));
  else
    await db
      .insert(vote)
      .values({ id: randomUUID(), userId, targetType: type, targetId: id, value })
      .onConflictDoUpdate({ target: [vote.userId, vote.targetType, vote.targetId], targetWhere: isNotNull(vote.userId), set: { value, updatedAt: new Date() } });
  refresh();
}
