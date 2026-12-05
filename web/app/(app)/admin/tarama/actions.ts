"use server";
import { revalidatePath } from "next/cache";
import { runLocked, type Summary } from "@/collect/run";
import { getSession, isAdmin } from "@/lib/session";

export type ScanState = { ok: boolean; error?: string; summary?: Summary };

export async function scanNowAction(): Promise<ScanState> {
  const s = await getSession();
  if (!s || !isAdmin(s)) return { ok: false, error: "Bu işlem için yetkin yok." };
  try {
    const summary = await runLocked("admin", { deadlineMs: 270_000 });
    if (!summary) return { ok: false, error: "Tarama zaten sürüyor." };
    revalidatePath("/admin/tarama");
    return { ok: true, summary };
  } catch (e) {
    console.error("tarama hatası", e);
    return { ok: false, error: "Tarama başarısız oldu. Ayrıntı sunucu günlüğünde." };
  }
}
