"use server";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { company, interest, job } from "@/db/schema";
import { getSession } from "@/lib/session";

/** Yıldız: kullanıcıya özel aç/kapa. Hedefin var olduğu doğrulanır (polimorfik anahtar, FK yok). */
export async function toggleInterest(targetType: "job" | "company", targetId: string) {
  const s = await getSession();
  if (!s) throw new Error("Oturum yok");
  if (targetType !== "job" && targetType !== "company") return;
  const userId = s.user.id;
  const key = and(eq(interest.userId, userId), eq(interest.targetType, targetType), eq(interest.targetId, targetId));
  const removed = await db.delete(interest).where(key).returning({ id: interest.targetId });
  if (!removed.length) {
    const t = targetType === "job" ? await db.select({ id: job.id }).from(job).where(eq(job.id, targetId)) : await db.select({ id: company.id }).from(company).where(eq(company.id, targetId));
    if (t.length) await db.insert(interest).values({ userId, targetType, targetId }).onConflictDoNothing();
  }
  for (const p of ["/ilanlar", "/firmalar", "/ilgilendiklerim"]) revalidatePath(p);
  revalidatePath("/ilanlar/[id]", "page");
  revalidatePath("/firmalar/[id]", "page");
}
