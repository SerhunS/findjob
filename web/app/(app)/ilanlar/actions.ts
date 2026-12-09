"use server";
import { and, eq, isNotNull } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { application, APPLICATION_STATUSES, vote } from "@/db/schema";
import { generateApplicationDocs } from "@/lib/documents";
import { buildJobCv, saveJobCv, setJobCvOrder, type Answer, type JobCvResult } from "@/lib/job-cv";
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
  revalidatePath("/ilgilendiklerim");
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

/** "Başvuru belgeleri oluştur": CV (PDF+Word) ve mail üretir, ilan sayfasındaki belgeler bölümüne götürür. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- useActionState imzası
export async function generateDocs(jobId: string, _prev: { error?: string } | null): Promise<{ error?: string } | null> {
  const userId = await me();
  const r = await generateApplicationDocs(userId, jobId);
  if ("error" in r) return { error: r.error };
  refresh();
  redirect(`/ilanlar/${encodeURIComponent(jobId)}#belgeler`);
}

/** "İlana uygun CV hazırla": onaylanan becerileri gerçeklere ekler, ilana özel CV'yi kurar ve önizleme verisini döndürür. İstemciye güvenilmez: sunucu yalnız raporda eksik görünen becerileri ve kendi kayıtlarını kabul eder. */
export async function buildJobCvAction(jobId: string, answers: Answer[], wantAi: boolean): Promise<{ error: string } | { result: JobCvResult }> {
  const userId = await me();
  const clean = (Array.isArray(answers) ? answers : []).map((a) => ({ skill: String(a?.skill ?? ""), evidence: typeof a?.evidence === "string" && a.evidence ? a.evidence : null }));
  const r = await buildJobCv(userId, jobId, clean, !!wantAi);
  if (!("error" in r)) refresh();
  return r;
}

/** İlana özel CV'nin bölüm sırası (null = varsayılana dön). Puanı etkilemez; yalnız bu ilanın job_cv'sine yazılır. */
export async function setJobCvOrderAction(jobId: string, order: string[] | null) {
  const userId = await me();
  const r = await setJobCvOrder(userId, jobId, order === null ? null : Array.isArray(order) ? order.map(String) : []);
  if (!("error" in r)) refresh();
  return r;
}

/** "Belgelerime kaydet". */
export async function saveJobCvAction(jobId: string): Promise<{ error: string } | { ok: true }> {
  const userId = await me();
  const r = await saveJobCv(userId, jobId);
  if (!("error" in r)) {
    refresh();
    revalidatePath("/profil/belgeler");
  }
  return r;
}

/** "Vazgeçtim": yalnızca hazırlık aşamasındaki başvuruyu siler; belgeler kalır. */
export async function giveUp(jobId: string) {
  const userId = await me();
  await db.delete(application).where(and(eq(application.userId, userId), eq(application.jobId, jobId), eq(application.status, "prepared")));
  refresh();
}

/** Başvuru sonrası durum güncellemesi (başvuruldu / yanıt geldi türleri). */
export async function setApplicationStatus(jobId: string, fd: FormData) {
  const userId = await me();
  const status = String(fd.get("status") ?? "");
  if (!(APPLICATION_STATUSES as readonly string[]).includes(status) || status === "prepared") return;
  await db.update(application).set({ status, updatedAt: new Date() }).where(and(eq(application.userId, userId), eq(application.jobId, jobId)));
  refresh();
}
