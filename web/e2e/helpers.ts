import { hashPassword } from "better-auth/crypto";
import { randomBytes, randomUUID } from "node:crypto";
import postgres from "postgres";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { drizzle } from "drizzle-orm/postgres-js";

export const ADMIN = { email: "admin@test.local", password: "admin-sifre-12345", name: "Test Admin" };
export const PASSWORD = "uzun-sifre-12345";

export const sql = postgres(process.env.TEST_DATABASE_URL!, { max: 2, prepare: false, onnotice: () => {} });

export const SETUP_TOKEN = process.env.SETUP_TOKEN!;

export async function resetDb(opts: { admin?: boolean } = {}) {
  await sql`drop schema if exists public cascade`;
  await sql`drop schema if exists drizzle cascade`;
  await sql`create schema public`;
  await migrate(drizzle(sql), { migrationsFolder: "./drizzle" });
  if (opts.admin === false) return;
  return insertUser(ADMIN.email, ADMIN.name, "admin", ADMIN.password);
}

/** profile=false: başlangıcı tamamlamamış yeni kullanıcı. Varsayılan: tamamlanmış profil (uygulama sayfaları açılsın). */
export async function insertUser(email: string, name: string, role: "admin" | "member", password = PASSWORD, profile = true) {
  const id = randomUUID();
  await sql`insert into "user" (id, name, email, role) values (${id}, ${name}, ${email}, ${role})`;
  await sql`insert into account (id, account_id, provider_id, user_id, password) values (${randomUUID()}, ${id}, 'credential', ${id}, ${await hashPassword(password)})`;
  if (profile) {
    await sql`insert into profile (user_id, seniority, fields, onboarding_step, kvkk_accepted_at) values (${id}, '{junior}', '{backend}', 3, now())`;
  }
  return id;
}

export async function adminId() {
  const [r] = await sql`select id from "user" where role = 'admin' limit 1`;
  return r.id as string;
}

export async function insertInvite(opts: { expiresInMs?: number; revoked?: boolean; used?: boolean } = {}) {
  const code = randomBytes(18).toString("base64url");
  const exp = new Date(Date.now() + (opts.expiresInMs ?? 7 * 86_400_000)).toISOString();
  const now = new Date().toISOString();
  await sql`insert into invites (id, code, created_by, expires_at, revoked_at, used_at)
            values (${randomUUID()}, ${code}, ${await adminId()}, ${exp}::timestamptz, ${opts.revoked ? now : null}::timestamptz, ${opts.used ? now : null}::timestamptz)`;
  return code;
}

export async function userCount() {
  const [r] = await sql`select count(*)::int as n from "user"`;
  return r.n as number;
}

export async function signUp(request: import("@playwright/test").APIRequestContext, body: Record<string, unknown>) {
  const res = await request.post("/api/auth/sign-up/email", { data: body, headers: { origin: `http://localhost:${process.env.E2E_PORT ?? 3100}` } });
  return { status: res.status(), json: (await res.json().catch(() => ({}))) as { code?: string; message?: string } };
}

export async function login(page: import("@playwright/test").Page, email: string, password: string) {
  await page.goto("/giris");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Giriş yap" }).click();
}
