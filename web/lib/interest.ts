import { and, eq, inArray } from "drizzle-orm";
import { db } from "../db";
import { interest } from "../db/schema";

/** Verilen hedeflerden kullanıcının yıldızladıkları. */
export async function interestedIds(userId: string, targetType: "job" | "company", ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const r = await db.select({ id: interest.targetId }).from(interest).where(and(eq(interest.userId, userId), eq(interest.targetType, targetType), inArray(interest.targetId, ids)));
  return new Set(r.map((x) => x.id));
}
