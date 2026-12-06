"use server";
import { and, eq, ne, sql as dsql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { studentVerification as sv } from "@/db/schema";
import { requireSession } from "@/lib/session";
import { checkCode, CODE_TTL_MS, hashCode, MAX_ATTEMPTS, MAX_SENDS_PER_HOUR, newCode, nextSendWindow, parseEduEmail, studentStatus } from "@/lib/student";
import { sendStudentCode } from "@/lib/student-mail";

export type StudentState = { error?: string; info?: string } | null;

export async function sendCode(_prev: StudentState, fd: FormData): Promise<StudentState> {
  const { user } = await requireSession();
  const parsed = parseEduEmail(String(fd.get("email") ?? ""));
  if (!parsed.ok) return { error: parsed.error };
  const [row] = await db.select().from(sv).where(eq(sv.userId, user.id));
  if (studentStatus(row?.verifiedAt) === "verified") return { error: "Öğrenci doğrulaman zaten geçerli." };
  const [taken] = await db.select({ id: sv.userId }).from(sv).where(and(eq(sv.email, parsed.email), ne(sv.userId, user.id), dsql`${sv.verifiedAt} is not null`));
  if (taken) return { error: "Bu okul e-postası başka bir hesapta doğrulanmış." };

  const win = nextSendWindow({ sendCount: row?.sendCount ?? 0, windowStart: row?.windowStartedAt ?? null });
  if (!win.allowed) return { error: `Saatte en fazla ${MAX_SENDS_PER_HOUR} kod isteyebilirsin. Biraz sonra tekrar dene.` };

  const code = newCode();
  const set = { email: parsed.email, codeHash: hashCode(code, user.id), expiresAt: new Date(Date.now() + CODE_TTL_MS), attempts: 0, sendCount: win.sendCount, windowStartedAt: win.windowStart };
  await db.insert(sv).values({ userId: user.id, ...set }).onConflictDoUpdate({ target: sv.userId, set });
  revalidatePath("/uyelik");

  const r = await sendStudentCode(parsed.email, code);
  if (r === "no-config") return { error: "Doğrulama e-postası şu an gönderilemiyor (yapılandırma eksik)" };
  if (r === "failed") return { error: "Doğrulama e-postası gönderilemedi. Biraz sonra tekrar dene." };
  return { info: `Kod ${parsed.email} adresine gönderildi. 15 dk geçerli.` };
}

export async function verifyCode(_prev: StudentState, fd: FormData): Promise<StudentState> {
  const { user } = await requireSession();
  const code = String(fd.get("code") ?? "");
  const [row] = await db.select().from(sv).where(eq(sv.userId, user.id));
  const res = checkCode(row, code, user.id);
  if (res === "none") return { error: "Önce e-postana kod iste." };
  if (res === "expired") return { error: "Kodun süresi doldu. Yeni kod iste." };
  if (res === "locked") return { error: "Çok fazla yanlış deneme. Bu kod geçersiz; yeni kod iste." };
  if (res === "wrong") {
    const [u] = await db.update(sv).set({ attempts: dsql`${sv.attempts} + 1` }).where(eq(sv.userId, user.id)).returning({ attempts: sv.attempts });
    revalidatePath("/uyelik");
    const left = MAX_ATTEMPTS - u.attempts;
    return { error: left > 0 ? `Kod yanlış. ${left} hakkın kaldı.` : "Çok fazla yanlış deneme. Bu kod geçersiz; yeni kod iste." };
  }
  try {
    await db.update(sv).set({ verifiedAt: new Date(), codeHash: null, expiresAt: null, attempts: 0 }).where(eq(sv.userId, user.id));
  } catch (e) {
    if ((e as { code?: string; cause?: { code?: string } }).cause?.code === "23505" || (e as { code?: string }).code === "23505") return { error: "Bu okul e-postası başka bir hesapta doğrulanmış." };
    throw e;
  }
  revalidatePath("/uyelik");
  return { info: "Öğrenci doğrulandı." };
}
