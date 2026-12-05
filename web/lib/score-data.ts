// Puanın veritabanı tarafı: kullanıcının puan profili (profil + gerçeklerden beceriler).
import { eq } from "drizzle-orm";
import { db } from "../db";
import { fact, profile } from "../db/schema";
import { skillTerms, type ScoreProfile } from "./score";

/** Profil yoksa null (puan gösterilmez, sıralama tarihe düşer). */
export async function getScoreProfile(userId: string): Promise<ScoreProfile | null> {
  const [p] = await db.select().from(profile).where(eq(profile.userId, userId));
  if (!p) return null;
  const facts = await db.select({ kind: fact.kind, data: fact.data }).from(fact).where(eq(fact.userId, userId));
  return { seniority: p.seniority, fields: p.fields, remoteOk: p.remoteOk, languages: p.languages, skills: skillTerms(facts) };
}
