"use server";
import { revalidatePath } from "next/cache";
import { InviteError, createInvite, revokeInvite } from "@/lib/invites";
import { getSession, isAdmin } from "@/lib/session";

export type CreateState = { ok: boolean; code?: string; error?: string; nonce?: number };

export async function createInviteAction(_prev: CreateState, formData: FormData): Promise<CreateState> {
  const s = await getSession();
  if (!s || !isAdmin(s)) return { ok: false, error: "Bu işlem için yetkin yok." };
  try {
    const inv = await createInvite({ createdBy: s.user.id, note: String(formData.get("note") ?? "") });
    revalidatePath("/admin/davetler");
    return { ok: true, code: inv.code, nonce: Date.now() };
  } catch (e) {
    if (e instanceof InviteError) return { ok: false, error: e.message };
    throw e;
  }
}

export async function revokeInviteAction(id: string): Promise<{ ok: boolean; error?: string }> {
  const s = await getSession();
  if (!s || !isAdmin(s)) return { ok: false, error: "Bu işlem için yetkin yok." };
  const ok = await revokeInvite(id);
  revalidatePath("/admin/davetler");
  return ok ? { ok: true } : { ok: false, error: "Davet iptal edilemedi; kullanılmış ya da zaten iptal edilmiş olabilir." };
}
