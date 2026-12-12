import { isNull, sql } from "drizzle-orm";
import { db } from "../db";
import { job } from "../db/schema";
import { FIELDS } from "./taxonomy";

export type LandingStats = { open: number; firms: number; byField: { id: string; label: string; count: number }[] };

/** Ana sayfa sayıları: açık ilan, ilanı olan firma ve alan başına açık ilan. Hata olursa null (sayfa sayısız çizilir). */
export async function landingStats(): Promise<LandingStats | null> {
  try {
    const [tot] = await db
      .select({ open: sql<number>`count(*)::int`, firms: sql<number>`count(distinct ${job.companyId})::int` })
      .from(job)
      .where(isNull(job.closedAt));
    const rows = await db.execute<{ f: string; n: number }>(sql`select f, count(*)::int as n from ${job}, unnest(${job.fields}) as f where ${job.closedAt} is null group by f`);
    const n = new Map([...rows].map((r) => [r.f, Number(r.n)]));
    const byField = FIELDS.map((f) => ({ id: f.id, label: f.label, count: n.get(f.id) ?? 0 }));
    return { open: tot?.open ?? 0, firms: tot?.firms ?? 0, byField };
  } catch {
    return null;
  }
}
