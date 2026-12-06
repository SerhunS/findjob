// LinkedIn kapsamı kotası: aylık istek sayacı (UTC takvim ayı), güne eşit bölüştürme, sorgu imleci, bekleyen Apify koşusu.
// Durum collect_state tablosunda (anahtar-değer). shortcut: ay/gün UTC'ye göre (İstanbul'a göre en çok 3 saat kayar).
import { eq, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { collectState } from "../db/schema";

export type Db = Pick<PostgresJsDatabase<Record<string, unknown>>, "select" | "insert" | "delete">;
export type QuotaKind = "jsearch" | "apify";

export const envInt = (name: string, def: number) => {
  const n = Number.parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(n) && n >= 0 ? n : def;
};
export const monthlyLimit = (k: QuotaKind) => (k === "jsearch" ? envInt("JSEARCH_MONTHLY", 200) : envInt("APIFY_MONTHLY_RUNS", 30));
export const monthKey = (now = new Date()) => now.toISOString().slice(0, 7);

/** Bu geceki pay: kalan kota / ayın kalan günü (bugün dahil), yukarı yuvarlanır. */
export function dailyBudget(monthly: number, used: number, now = new Date()): number {
  const left = monthly - used;
  if (left <= 0) return 0;
  const days = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate() - now.getUTCDate() + 1;
  return Math.ceil(left / days);
}

/** İmleçten başlayıp n sorgu, dönerek; her sorgu tekrar etmeden önce bir kez kullanılır. */
export function pick<T>(all: T[], n: number, cursor: number): T[] {
  if (!all.length || n <= 0) return [];
  const take = Math.min(n, all.length);
  const start = ((cursor % all.length) + all.length) % all.length;
  return Array.from({ length: take }, (_, i) => all[(start + i) % all.length]);
}

export async function getState<T>(db: Db, key: string): Promise<T | null> {
  const [r] = await db.select({ v: collectState.value }).from(collectState).where(eq(collectState.key, key));
  return (r?.v as T) ?? null;
}
export async function setState(db: Db, key: string, value: unknown | null): Promise<void> {
  if (value === null) await db.delete(collectState).where(eq(collectState.key, key));
  else await db.insert(collectState).values({ key, value }).onConflictDoUpdate({ target: collectState.key, set: { value, updatedAt: sql`now()` } });
}

export async function getUsed(db: Db, k: QuotaKind, now = new Date()): Promise<number> {
  return (await getState<{ n: number }>(db, `quota:${k}:${monthKey(now)}`))?.n ?? 0;
}
export async function addUsed(db: Db, k: QuotaKind, n: number, now = new Date()): Promise<void> {
  if (n > 0) await setState(db, `quota:${k}:${monthKey(now)}`, { n: (await getUsed(db, k, now)) + n });
}
export const getCursor = async (db: Db, k: QuotaKind) => (await getState<{ n: number }>(db, `cursor:${k}`))?.n ?? 0;
export const setCursor = (db: Db, k: QuotaKind, n: number) => setState(db, `cursor:${k}`, { n });

export async function quotaSummary(db: Db, now = new Date()) {
  const [js, ap] = await Promise.all([getUsed(db, "jsearch", now), getUsed(db, "apify", now)]);
  return { jsearch: { used: js, limit: monthlyLimit("jsearch") }, apify: { used: ap, limit: monthlyLimit("apify") } };
}
