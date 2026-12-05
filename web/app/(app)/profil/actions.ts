"use server";
import { and, count, eq, sql as dsql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { fact, profile, user } from "@/db/schema";
import { USER_LOCK_KEY } from "@/lib/constants";
import { FACT_SPECS, isFactKind, parseFact } from "@/lib/facts";
import { getProfile, isOnboarded, markCvFactsChanged } from "@/lib/profile";
import { cleanTags } from "@/lib/profile-select";
import { requireSession } from "@/lib/session";
import { ONBOARDING_DONE } from "@/lib/steps";
import { validateSearchProfile } from "@/lib/taxonomy";

export type ActionState = { error?: string; ok?: boolean } | null;
const MAX_FACTS = 100;

/** Hedef: KVKK onayı + seviye + alan. Satır ancak ikisiyle oluşur (DB denetimleri gevşetilmez). */
export async function saveTarget(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { user: u } = await requireSession();
  const seniority = fd.getAll("seniority").map(String);
  const fields = fd.getAll("fields").map(String);
  const errors = validateSearchProfile({ seniority, fields });
  if (errors.length) return { error: errors[0] };

  const existing = await getProfile(u.id);
  if (!existing && fd.get("kvkk") !== "on") return { error: "Devam etmek için KVKK aydınlatma metnini onaylayın." };

  const now = new Date();
  await db
    .insert(profile)
    .values({ userId: u.id, seniority, fields, kvkkAcceptedAt: now, onboardingStep: 1 })
    .onConflictDoUpdate({ target: profile.userId, set: { seniority, fields, updatedAt: now } });
  // shortcut: alanı çıkarılan rolün CV'si silinmez; CV ekranı (F1-5) yetim rolleri gösterecek.
  if (!isOnboarded(existing)) redirect("/baslangic/tercihler");
  revalidatePath("/profil/arama");
  return { ok: true };
}

export async function savePrefs(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { user: u } = await requireSession();
  const existing = await getProfile(u.id);
  if (!existing) redirect("/baslangic/hedef");
  const locations = cleanTags(fd.getAll("locations").map(String));
  const languages = cleanTags(fd.getAll("languages").map(String));
  const remoteOk = fd.get("remoteOk") === "on";
  await db
    .update(profile)
    .set({ locations, languages, remoteOk, onboardingStep: Math.max(existing.onboardingStep, 2), updatedAt: new Date() })
    .where(eq(profile.userId, u.id));
  if (!isOnboarded(existing)) redirect("/baslangic/gercekler");
  revalidatePath("/profil/arama");
  return { ok: true };
}

export async function finishOnboarding() {
  const { user: u } = await requireSession();
  const existing = await getProfile(u.id);
  if (!existing || existing.onboardingStep < 2) redirect("/baslangic");
  await db.update(profile).set({ onboardingStep: ONBOARDING_DONE, updatedAt: new Date() }).where(eq(profile.userId, u.id));
  redirect("/ilanlar");
}

export async function saveFact(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { user: u } = await requireSession();
  const kind = String(fd.get("kind") ?? "");
  if (!isFactKind(kind)) return { error: "Geçersiz tür." };
  const raw: Record<string, string> = {};
  for (const s of FACT_SPECS[kind]) raw[s.key] = String(fd.get(s.key) ?? "");
  const parsed = parseFact(kind, raw);
  if ("error" in parsed) return { error: parsed.error };

  const id = String(fd.get("id") ?? "");
  if (id) {
    // Yalnız kendi satırı ve aynı tür güncellenir.
    const r = await db.update(fact).set({ data: parsed.data, updatedAt: new Date() }).where(and(eq(fact.id, id), eq(fact.userId, u.id), eq(fact.kind, kind))).returning({ id: fact.id });
    if (!r.length) return { error: "Kayıt bulunamadı." };
  } else {
    const [{ n }] = await db.select({ n: count() }).from(fact).where(eq(fact.userId, u.id));
    if (n >= MAX_FACTS) return { error: `En fazla ${MAX_FACTS} kayıt eklenebilir.` };
    // shortcut: sıralama created_at ile; fact.sort kullanılmıyor (elle sıralama gerekirse eklenir).
    await db.insert(fact).values({ id: randomUUID(), userId: u.id, kind, data: parsed.data });
  }
  await markCvFactsChanged(u.id);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteFact(fd: FormData) {
  const { user: u } = await requireSession();
  await db.delete(fact).where(and(eq(fact.id, String(fd.get("id") ?? "")), eq(fact.userId, u.id)));
  await markCvFactsChanged(u.id);
  revalidatePath("/", "layout");
}

/** Hesabı siler: kullanıcı satırı silinince profil, gerçekler, CV, oturum cascade gider; oylar anonim kalır. */
export async function deleteAccount(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const { user: u } = await requireSession();
  if (String(fd.get("email") ?? "").trim().toLowerCase() !== u.email.toLowerCase()) return { error: "E-posta adresi eşleşmiyor." };
  const result = await db.transaction(async (tx) => {
    await tx.execute(dsql`select pg_advisory_xact_lock(${USER_LOCK_KEY})`);
    const [me] = await tx.select({ role: user.role }).from(user).where(eq(user.id, u.id));
    if (!me) return "gone" as const;
    if (me.role === "admin") {
      const [{ n }] = await tx.select({ n: count() }).from(user).where(eq(user.role, "admin"));
      if (n <= 1) return "last-admin" as const;
    }
    try {
      await tx.delete(user).where(eq(user.id, u.id));
    } catch {
      return "blocked" as const; // davet üretmiş admin: invites.created_by restrict
    }
    return "ok" as const;
  });
  if (result === "last-admin") return { error: "Tek admin hesabı silinemez." };
  if (result === "blocked") return { error: "Bu hesapla üretilmiş davetler var; hesap şimdilik silinemiyor." };
  redirect("/");
}
