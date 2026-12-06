"use server";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { getSession, isAdmin } from "@/lib/session";
import { KIND_RE } from "@/lib/health";
import { JOB_SENIORITY_IDS } from "@/lib/taxonomy";

/** Tek ilan etiketler. Tahmin istemciden alınmaz; ilanın o anki değeri okunur. */
export async function labelAction(fd: FormData) {
  const s = await getSession();
  if (!s || !isAdmin(s)) return;
  const kind = String(fd.get("kind") ?? "");
  const jobId = String(fd.get("jobId") ?? "");
  const actual = String(fd.get("actual") ?? "").trim().slice(0, 100);
  if (!KIND_RE.test(kind) || !actual) return;
  if (kind.startsWith("seniority") && !(JOB_SENIORITY_IDS as readonly string[]).includes(actual)) return;
  const [j] = (await db.execute(sql`select seniority, array_to_string(places, ', ') as places from job where id = ${jobId}`)) as unknown as { seniority: string; places: string }[];
  if (!j) return;
  const predicted = kind === "location" ? j.places : j.seniority;
  await db.execute(sql`insert into seniority_label (id, kind, job_id, predicted, actual, labeled_by)
    values (${randomUUID()}, ${kind}, ${jobId}, ${predicted}, ${actual}, ${s.user.id})
    on conflict (kind, job_id) do update set actual = excluded.actual, predicted = excluded.predicted, labeled_by = excluded.labeled_by, labeled_at = now()`);
  revalidatePath("/admin/saglik");
  revalidatePath("/admin/saglik/ornekleme");
  redirect(`/admin/saglik/ornekleme?kind=${encodeURIComponent(kind)}`);
}
