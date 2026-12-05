import { randomBytes, randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { user, verification } from "@/db/schema";

export const RESET_HOURS = 24;

/** Better Auth'un /reset-password ucunun beklediği kaydı üretir; e-posta gönderilmez, link admin tarafından iletilir. */
export async function createResetLink(email: string, baseUrl: string): Promise<string | null> {
  const [u] = await db.select({ id: user.id }).from(user).where(eq(user.email, email.trim().toLowerCase())).limit(1);
  return u ? createResetLinkForUser(u.id, baseUrl) : null;
}

export async function createResetLinkForUser(userId: string, baseUrl: string): Promise<string> {
  const u = { id: userId };
  const token = randomBytes(24).toString("base64url");
  await db.insert(verification).values({
    id: randomUUID(),
    identifier: `reset-password:${token}`,
    value: u.id,
    expiresAt: new Date(Date.now() + RESET_HOURS * 3600_000),
  });
  return `${baseUrl.replace(/\/$/, "")}/sifre-yenile?token=${token}`;
}
