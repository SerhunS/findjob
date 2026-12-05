import { and, eq, sql } from "drizzle-orm";
import { db } from "../db";
import { cv, profile } from "../db/schema";
import { ONBOARDING_DONE } from "./steps";

export async function getProfile(userId: string) {
  const [p] = await db.select().from(profile).where(eq(profile.userId, userId)).limit(1);
  return p ?? null;
}

export const isOnboarded = (p: { onboardingStep: number } | null) => !!p && p.onboardingStep >= ONBOARDING_DONE;

/** Gerçekler değişti: elle düzenlenmiş CV'ler "güncelleyeyim mi?" diye sorulsun diye işaretlenir. */
export async function markCvFactsChanged(userId: string) {
  await db.update(cv).set({ factsChangedAt: sql`now()` }).where(and(eq(cv.userId, userId), eq(cv.manuallyEdited, true)));
}
