"use server";
import { and, eq, isNotNull } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { application, vote } from "@/db/schema";
import { getSession } from "@/lib/session";

// Yalnızca oturumdaki kullanıcının kendi satırları yazılır/silinir; jobId yalnızca hedeftir.
async function me() {
  const s = await getSession();
  if (!s) throw new Error("Oturum yok");
  return s.user.id;
}

const refresh = () => {
  revalidatePath("/ilanlar");
  revalidatePath("/ilanlar/[id]", "page");
};

/** "Bana uygun değil": yalnızca bu kullanıcı için gizler. */
export async function hideJob(jobId: string) {
  const userId = await me();
  await db
    .insert(vote)
    .values({ id: randomUUID(), userId, targetType: "job", targetId: jobId, value: "not_for_me" })
    .onConflictDoUpdate({ target: [vote.userId, vote.targetType, vote.targetId], targetWhere: isNotNull(vote.userId), set: { value: "not_for_me", updatedAt: new Date() } });
  refresh();
}

export async function unhideJob(jobId: string) {
  const userId = await me();
  await db.delete(vote).where(and(eq(vote.userId, userId), eq(vote.targetType, "job"), eq(vote.targetId, jobId), eq(vote.value, "not_for_me")));
  refresh();
}

/** "Başvurdum": hazırlanmış paketi başvuruya çevirir; ilerlemiş durumu (mülakat vb.) geri almaz. */
export async function markApplied(jobId: string) {
  const userId = await me();
  await db
    .insert(application)
    .values({ id: randomUUID(), userId, jobId, status: "applied" })
    .onConflictDoUpdate({ target: [application.userId, application.jobId], set: { status: "applied", updatedAt: new Date() }, setWhere: eq(application.status, "prepared") });
  refresh();
}
