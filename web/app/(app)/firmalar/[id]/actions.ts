"use server";
import { revalidatePath } from "next/cache";
import { generateGeneralDocs } from "@/lib/general-apply";
import { getSession } from "@/lib/session";

export type GenState = { error?: string } | null;

/** Firmaya genel başvuru belgelerini hazırlar (en uygun alanın CV'si + mail), job_id null. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- useActionState imzası
export async function generateGeneral(companyId: string, _prev: GenState): Promise<GenState> {
  const s = await getSession();
  if (!s) throw new Error("Oturum yok");
  const r = await generateGeneralDocs(s.user.id, companyId);
  if ("error" in r) return { error: r.error };
  revalidatePath("/firmalar/[id]", "page");
  revalidatePath("/ilgilendiklerim");
  revalidatePath("/profil/belgeler");
  return null;
}
