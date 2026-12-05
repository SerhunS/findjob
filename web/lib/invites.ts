import { and, count, desc, eq, gt, isNull, sql as dsql } from "drizzle-orm";
import { randomBytes, randomUUID } from "node:crypto";
import { db } from "../db";
import { invites, user } from "../db/schema";
import { INVITE_TTL_DAYS, MAX_USERS, USER_LOCK_KEY } from "./constants";

export type InviteErrorCode =
  | "INVITE_REQUIRED"
  | "INVITE_NOT_FOUND"
  | "INVITE_USED"
  | "INVITE_EXPIRED"
  | "INVITE_REVOKED"
  | "USER_LIMIT";

export const INVITE_MESSAGES: Record<InviteErrorCode, string> = {
  INVITE_REQUIRED: "Kayıt için davet kodu gerekir.",
  INVITE_NOT_FOUND: "Davet kodu geçersiz. Davet eden kişiden yeni bir link iste.",
  INVITE_USED: "Bu davet daha önce kullanılmış. Davet eden kişiden yeni bir link iste.",
  INVITE_EXPIRED: "Bu davetin süresi dolmuş. Davet eden kişiden yeni bir link iste.",
  INVITE_REVOKED: "Bu davet iptal edilmiş. Davet eden kişiyle iletişime geç.",
  USER_LIMIT: `Kullanıcı sınırına (${MAX_USERS}) ulaşıldı. Davet eden kişiyle iletişime geç.`,
};

export class InviteError extends Error {
  constructor(public code: InviteErrorCode) {
    super(INVITE_MESSAGES[code]);
  }
}

export type InviteStatus = "pending" | "used" | "expired" | "revoked";

export function inviteStatus(i: { usedAt: Date | null; revokedAt: Date | null; expiresAt: Date }, now = new Date()): InviteStatus {
  if (i.usedAt) return "used";
  if (i.revokedAt) return "revoked";
  if (i.expiresAt <= now) return "expired";
  return "pending";
}

export async function countUsers(): Promise<number> {
  const [r] = await db.select({ n: count() }).from(user);
  return r.n;
}

/** Davet linki üretir. Kullanıcı sayısı sınıra ulaştıysa USER_LIMIT fırlatır. */
export async function createInvite(opts: { createdBy: string; note?: string; now?: Date }) {
  const now = opts.now ?? new Date();
  return db.transaction(async (tx) => {
    await tx.execute(dsql`select pg_advisory_xact_lock(${USER_LOCK_KEY})`);
    const [{ n }] = await tx.select({ n: count() }).from(user);
    if (n >= MAX_USERS) throw new InviteError("USER_LIMIT");
    const [row] = await tx
      .insert(invites)
      .values({
        id: randomUUID(),
        code: randomBytes(24).toString("base64url"),
        note: opts.note?.trim().slice(0, 120) || null,
        createdBy: opts.createdBy,
        expiresAt: new Date(now.getTime() + INVITE_TTL_DAYS * 86_400_000),
      })
      .returning();
    return row;
  });
}

export async function revokeInvite(id: string): Promise<boolean> {
  const rows = await db
    .update(invites)
    .set({ revokedAt: new Date() })
    .where(and(eq(invites.id, id), isNull(invites.usedAt), isNull(invites.revokedAt)))
    .returning({ id: invites.id });
  return rows.length > 0;
}

export async function listInvites() {
  const rows = await db
    .select({
      id: invites.id,
      code: invites.code,
      note: invites.note,
      createdAt: invites.createdAt,
      expiresAt: invites.expiresAt,
      usedAt: invites.usedAt,
      revokedAt: invites.revokedAt,
      usedByName: user.name,
      usedByEmail: user.email,
    })
    .from(invites)
    .leftJoin(user, eq(invites.usedBy, user.id))
    .orderBy(desc(invites.createdAt))
    .limit(100);
  return rows.map((r) => ({ ...r, status: inviteStatus(r) }));
}

/** Salt okunur durum denetimi (davet sayfası ve ön doğrulama için). */
export async function inspectInvite(code: string | undefined | null) {
  if (!code) return { ok: false as const, error: "INVITE_REQUIRED" as const };
  const [row] = await db
    .select({
      usedAt: invites.usedAt,
      revokedAt: invites.revokedAt,
      expiresAt: invites.expiresAt,
      inviter: user.name,
    })
    .from(invites)
    .innerJoin(user, eq(invites.createdBy, user.id))
    .where(eq(invites.code, code))
    .limit(1);
  if (!row) return { ok: false as const, error: "INVITE_NOT_FOUND" as const };
  const s = inviteStatus(row);
  if (s === "used") return { ok: false as const, error: "INVITE_USED" as const };
  if (s === "revoked") return { ok: false as const, error: "INVITE_REVOKED" as const };
  if (s === "expired") return { ok: false as const, error: "INVITE_EXPIRED" as const };
  if ((await countUsers()) >= MAX_USERS) return { ok: false as const, error: "USER_LIMIT" as const };
  return { ok: true as const, inviter: row.inviter };
}

/**
 * Daveti tek hamlede (atomik) kullanıldı olarak işaretler. Kullanıcı sayısı sınırını da
 * aynı kilit altında denetler. Başarısızsa InviteError fırlatır.
 */
export async function claimInvite(code: string | undefined | null): Promise<void> {
  if (!code) throw new InviteError("INVITE_REQUIRED");
  await db.transaction(async (tx) => {
    await tx.execute(dsql`select pg_advisory_xact_lock(${USER_LOCK_KEY})`);
    const [{ n }] = await tx.select({ n: count() }).from(user);
    const claimed = await tx
      .update(invites)
      .set({ usedAt: new Date() })
      .where(and(eq(invites.code, code), isNull(invites.usedAt), isNull(invites.revokedAt), gt(invites.expiresAt, new Date())))
      .returning({ id: invites.id });
    if (claimed.length === 0) {
      const r = await inspectInviteRaw(tx, code);
      throw new InviteError(r);
    }
    if (n >= MAX_USERS) throw new InviteError("USER_LIMIT"); // tx geri alınır, davet tüketilmez
  });
}

async function inspectInviteRaw(tx: Pick<typeof db, "select">, code: string): Promise<InviteErrorCode> {
  const [row] = await tx.select().from(invites).where(eq(invites.code, code)).limit(1);
  if (!row) return "INVITE_NOT_FOUND";
  const s = inviteStatus(row);
  if (s === "used") return "INVITE_USED";
  if (s === "revoked") return "INVITE_REVOKED";
  return "INVITE_EXPIRED";
}

export async function attachInviteUser(code: string, userId: string) {
  await db
    .update(invites)
    .set({ usedBy: userId })
    .where(and(eq(invites.code, code), isNull(invites.usedBy)));
}

/** Kayıt başarısız olduysa (ör. e-posta zaten kayıtlı) davet hakkını geri verir. */
export async function releaseInvite(code: string) {
  await db
    .update(invites)
    .set({ usedAt: null })
    .where(and(eq(invites.code, code), isNull(invites.usedBy)));
}
