import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { db, schema } from "@/db";
import { SESSION_DAYS } from "./constants";
import { INVITE_MESSAGES, InviteError, attachInviteUser, claimInvite, releaseInvite } from "./invites";

const SIGN_UP = "/sign-up/email";

function inviteCodeOf(ctx: { body?: unknown }): string | undefined {
  const b = ctx.body as { inviteCode?: unknown } | undefined;
  return typeof b?.inviteCode === "string" && b.inviteCode.length > 0 ? b.inviteCode : undefined;
}

// Vercel dağıtım adresleri (https://findjob-<hash>-beyser.vercel.app) ana alan adıyla aynı uygulamadır; "Invalid origin" vermesin.
const trustedOrigins = [
  "https://findjob-*-beyser.vercel.app",
  "https://findjob-beyser.vercel.app",
  ...[process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL].filter(Boolean).map((h) => `https://${h}`),
];

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,
  trustedOrigins,
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false, // e-posta gönderimi yok
    minPasswordLength: 10,
    maxPasswordLength: 128,
    autoSignIn: true,
  },
  session: {
    expiresIn: 60 * 60 * 24 * SESSION_DAYS,
    updateAge: 60 * 60 * 24,
  },
  user: {
    additionalFields: {
      // Yalnızca sunucu atar; istemciden girdi kabul edilmez.
      role: { type: "string", required: false, defaultValue: "member", input: false },
    },
  },
  rateLimit: {
    enabled: process.env.AUTH_RATE_LIMIT !== "off",
    storage: "database",
    window: 60,
    max: 60,
    customRules: {
      "/sign-in/email": { window: 60, max: 8 },
      "/sign-up/email": { window: 60, max: 8 },
    },
  },
  hooks: {
    // Kayıt öncesi sunucu denetimi: geçerli davet atomik olarak tüketilir, yoksa kayıt reddedilir.
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== SIGN_UP) return;
      try {
        await claimInvite(inviteCodeOf(ctx));
      } catch (e) {
        if (e instanceof InviteError) throw new APIError("FORBIDDEN", { code: e.code, message: e.message });
        throw e;
      }
    }),
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== SIGN_UP) return;
      const code = inviteCodeOf(ctx);
      if (!code) return;
      const created = ctx.context.newSession?.user;
      if (created) await attachInviteUser(code, created.id);
      else await releaseInvite(code); // kayıt başarısız → davet hakkı geri verilir
    }),
  },
  databaseHooks: {
    user: {
      create: {
        // Savunma katmanı: kullanıcı yalnızca davetli kayıt uç noktasından oluşturulabilir.
        before: async (_u, ctx) => {
          if (!ctx || ctx.path !== SIGN_UP) return false;
        },
      },
    },
  },
  plugins: [nextCookies()], // en sonda olmalı
});

export type Session = typeof auth.$Infer.Session;
export { INVITE_MESSAGES };
