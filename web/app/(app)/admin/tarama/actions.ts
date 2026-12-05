"use server";
import { revalidatePath } from "next/cache";
import { runLocked, type Summary } from "@/collect/run";
import { db } from "@/db";
import { fillDescriptions } from "@/lib/job-detail";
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

export type FillState = { ok: boolean; error?: string; filled?: number; remaining?: number };

// Sunucu eylemi 300 sn'de kesilir; son isteğin 30 sn zaman aşımı payı bırakılır.
export async function fillDescriptionsAction(): Promise<FillState> {
  const s = await getSession();
  if (!s || !isAdmin(s)) return { ok: false, error: "Bu işlem için yetkin yok." };
  try {
    const r = await fillDescriptions(db, Date.now() + 240_000);
    revalidatePath("/admin/tarama");
    return { ok: true, ...r };
  } catch (e) {
    console.error("açıklama tamamlama hatası", e);
    return { ok: false, error: "İşlem başarısız oldu. Ayrıntı sunucu günlüğünde." };
  }
}
