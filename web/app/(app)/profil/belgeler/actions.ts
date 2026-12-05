"use server";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { document } from "@/db/schema";
import { requireSession } from "@/lib/session";

export async function deleteDocument(id: string) {
  const { user } = await requireSession();
  await db.delete(document).where(and(eq(document.id, id), eq(document.userId, user.id)));
  revalidatePath("/profil/belgeler");
  revalidatePath("/ilgilendiklerim");
  revalidatePath("/ilanlar/[id]", "page");
}
