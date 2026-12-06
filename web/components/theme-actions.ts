"use server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profile } from "@/db/schema";
import { getSession } from "@/lib/session";

/** Tema seçimini profile yazar (oturum yoksa sessizce çıkar; yerel tercih zaten localStorage'da). */
export async function saveTheme(theme: string) {
  if (theme !== "light" && theme !== "dark") return;
  const s = await getSession();
  if (!s) return;
  await db.update(profile).set({ theme }).where(eq(profile.userId, s.user.id));
}
