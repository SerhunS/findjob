"use server";
import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { user } from "@/db/schema";
import { createResetLinkForUser } from "@/lib/reset-link";
import { getSession, isAdmin } from "@/lib/session";

type Result = { ok: boolean; url?: string; error?: string };
const NO_AUTH: Result = { ok: false, error: "Bu işlem için yetkin yok." };

export async function resetLinkAction(userId: string): Promise<Result> {
  const s = await getSession();
  if (!s || !isAdmin(s)) return NO_AUTH;
  const [u] = await db.select({ id: user.id }).from(user).where(eq(user.id, userId)).limit(1);
  if (!u) return { ok: false, error: "Kullanıcı bulunamadı." };
  return { ok: true, url: await createResetLinkForUser(u.id, process.env.BETTER_AUTH_URL ?? "") };
}

// Silinen kullanıcının oturumu, profili, gerçekleri, CV'leri ve başvuruları silinir; oyları anonim kalır (FK set null).
export async function deleteUserAction(userId: string): Promise<Result> {
  const s = await getSession();
  if (!s || !isAdmin(s)) return NO_AUTH;
  if (userId === s.user.id) return { ok: false, error: "Kendi hesabını buradan silemezsin." };
  const gone = await db.delete(user).where(and(eq(user.id, userId), ne(user.role, "admin"))).returning({ id: user.id });
  revalidatePath("/admin/kullanicilar");
  revalidatePath("/admin/davetler");
  return gone.length ? { ok: true } : { ok: false, error: "Silinemedi. Admin hesapları buradan silinmez." };
}

// Rol değiştirme: yalnızca admin; kendi rolünü değiştiremez (son admin kendini düşürüp paneli kilitlemesin).
export async function setRoleAction(userId: string, role: "admin" | "member"): Promise<Result> {
  const s = await getSession();
  if (!s || !isAdmin(s)) return NO_AUTH;
  if (role !== "admin" && role !== "member") return { ok: false, error: "Geçersiz rol." };
  if (userId === s.user.id) return { ok: false, error: "Kendi rolünü değiştiremezsin." };
  const done = await db.update(user).set({ role }).where(eq(user.id, userId)).returning({ id: user.id });
  revalidatePath("/admin/kullanicilar");
  return done.length ? { ok: true } : { ok: false, error: "Kullanıcı bulunamadı." };
}
