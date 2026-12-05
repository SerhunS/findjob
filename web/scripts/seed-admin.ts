import { loadEnv } from "./env";
loadEnv();
import { hashPassword } from "better-auth/crypto";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

async function main() {
  const email = arg("email")?.trim().toLowerCase();
  const password = arg("password");
  const name = arg("name")?.trim() || "Admin";
  if (!email || !password) {
    console.error("Kullanım: npm run seed:admin -- --email ornek@site.com --password '...' [--name 'Ad Soyad']");
    process.exit(1);
  }
  if (password.length < 10) {
    console.error("Şifre en az 10 karakter olmalı.");
    process.exit(1);
  }
  const { db, closeDb } = await import("../db");
  const { user, account } = await import("../db/schema");
  const [existing] = await db.select().from(user).where(eq(user.email, email)).limit(1);
  if (existing) {
    console.error(`Bu e-posta zaten kayıtlı (${existing.role}). Değişiklik yapılmadı.`);
    await closeDb();
    process.exit(1);
  }
  const admins = await db.select({ id: user.id }).from(user).where(eq(user.role, "admin")).limit(1);
  if (admins.length > 0) {
    console.error("Zaten bir admin var. Tek admin kuralı gereği yeni admin oluşturulmadı.");
    await closeDb();
    process.exit(1);
  }
  const id = randomUUID();
  const hash = await hashPassword(password);
  await db.transaction(async (tx) => {
    await tx.insert(user).values({ id, name, email, role: "admin", emailVerified: false });
    await tx.insert(account).values({ id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: hash });
  });
  console.log(`Admin oluşturuldu: ${email}`);
  await closeDb();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
