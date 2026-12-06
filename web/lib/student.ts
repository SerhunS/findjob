// Öğrenci doğrulaması: saf yardımcılar (e-posta, kod, süre, deneme sınırları).
import { createHash, randomInt, timingSafeEqual } from "node:crypto";

export const CODE_TTL_MS = 15 * 60_000;
export const MAX_ATTEMPTS = 5;
export const MAX_SENDS_PER_HOUR = 3;
export const SEND_WINDOW_MS = 3_600_000;
export const VALID_DAYS = 365;
export const EDU_ERROR = "Okul e-postan .edu.tr ile bitmeli";

/** Küçük harf + kırpma; yalnızca alan adı .edu.tr ile biten, tek @'li adres kabul edilir. */
export function parseEduEmail(raw: string): { ok: true; email: string } | { ok: false; error: string } {
  const email = raw.trim().toLowerCase();
  const m = /^[^\s@]+@([^\s@]+)$/.exec(email);
  if (!m || !/^([a-z0-9-]+\.)+edu\.tr$/.test(m[1])) return { ok: false, error: EDU_ERROR };
  return { ok: true, email };
}

export const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");
export const hashCode = (code: string, userId: string) => createHash("sha256").update(code + userId).digest("hex");

export type CodeRow = { codeHash: string | null; expiresAt: Date | null; attempts: number };
export type CodeCheck = "ok" | "wrong" | "expired" | "locked" | "none";

/** Kodu denetler. "wrong" sonucunda çağıran attempts'i artırır. */
export function checkCode(row: CodeRow | null | undefined, code: string, userId: string, now = new Date()): CodeCheck {
  if (!row?.codeHash || !row.expiresAt) return "none";
  if (row.attempts >= MAX_ATTEMPTS) return "locked";
  if (row.expiresAt.getTime() <= now.getTime()) return "expired";
  const a = Buffer.from(hashCode(code.trim(), userId));
  const b = Buffer.from(row.codeHash);
  return a.length === b.length && timingSafeEqual(a, b) ? "ok" : "wrong";
}

/** Saatte en çok 3 gönderim: pencere bir saatten eskiyse sayaç sıfırlanır. */
export function nextSendWindow(w: { sendCount: number; windowStart: Date | null }, now = new Date()): { allowed: boolean; sendCount: number; windowStart: Date } {
  const fresh = !w.windowStart || now.getTime() - w.windowStart.getTime() >= SEND_WINDOW_MS;
  const count = fresh ? 0 : w.sendCount;
  if (count >= MAX_SENDS_PER_HOUR) return { allowed: false, sendCount: count, windowStart: w.windowStart! };
  return { allowed: true, sendCount: count + 1, windowStart: fresh ? now : w.windowStart! };
}

export type StudentStatus = "none" | "verified" | "expired";
export const expiresOn = (verifiedAt: Date) => new Date(verifiedAt.getTime() + VALID_DAYS * 86_400_000);
export function studentStatus(verifiedAt: Date | null | undefined, now = new Date()): StudentStatus {
  if (!verifiedAt) return "none";
  return expiresOn(verifiedAt).getTime() > now.getTime() ? "verified" : "expired";
}
