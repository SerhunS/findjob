import { hashPassword } from "better-auth/crypto";
import { count, sql as dsql } from "drizzle-orm";
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { db } from "../db";
import { account, user } from "../db/schema";
import { USER_LOCK_KEY } from "./constants";

export const SETUP_TOKEN_MIN = 32;

/** İstenen token SETUP_TOKEN ile eşleşiyor mu? Tanımsız ya da 32 karakterden kısaysa her zaman false. */
export function setupTokenOk(given: string | undefined | null): boolean {
  const expected = process.env.SETUP_TOKEN;
  if (!expected || expected.length < SETUP_TOKEN_MIN || !given) return false;
  // Özetlerini karşılaştırmak uzunluk sızıntısını da önler (timingSafeEqual eşit uzunluk ister).
  const h = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(h(given), h(expected));
}

/** /kurulum yalnızca doğru token VE sıfır kullanıcı varken açıktır. */
export async function setupOpen(token: string | undefined | null): Promise<boolean> {
  if (!setupTokenOk(token)) return false;
  const [{ n }] = await db.select({ n: count() }).from(user);
  return n === 0;
}

/**
 * İlk admini oluşturur. Kullanıcı sayısı kontrolü ve ekleme aynı transaction'da, kullanıcı
 * kilidi (davet/kayıtla aynı advisory kilit) altında yapılır; eşzamanlı iki istekten yalnız biri geçer.
 * Davetli kayıt akışına (lib/auth.ts) dokunmaz; şifre özeti seed:admin ile aynı yöntemle üretilir.
 */
export async function createFirstAdmin(input: { name: string; email: string; password: string }): Promise<"ok" | "closed" | "exists"> {
  const hash = await hashPassword(input.password);
  return db.transaction(async (tx) => {
    await tx.execute(dsql`select pg_advisory_xact_lock(${USER_LOCK_KEY})`);
    const [{ n }] = await tx.select({ n: count() }).from(user);
    if (n > 0) return "closed" as const;
    const id = randomUUID();
    await tx.insert(user).values({ id, name: input.name, email: input.email, role: "admin", emailVerified: false });
    await tx.insert(account).values({ id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: hash });
    return "ok" as const;
  });
}
