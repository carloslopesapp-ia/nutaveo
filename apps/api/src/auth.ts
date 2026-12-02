/**
 * Login com Better Auth, a correr dentro da API (o "porteiro dentro de casa").
 * Email + palavra-passe, com confirmação de email obrigatória.
 * A sessão é um cookie seguro (httpOnly) em api.nutaveo.com.
 */
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { locales } from "@nutaveo/i18n";
import type { Db } from "./db/client";
import * as schema from "./db/schema";
import { buildEmail, type EmailSender } from "./email";

export type AuthConfig = {
  db: Db;
  secret: string;
  /** Endereço público da API, ex.: https://api.nutaveo.com */
  baseURL: string;
  /** Origens que podem usar o login (app, admin, localhost). */
  trustedOrigins: string[];
  sendEmail: EmailSender;
  /** Desligar só nos testes automáticos. */
  rateLimit?: boolean;
};

export function createAuth(cfg: AuthConfig) {
  return betterAuth({
    appName: "Nutaveo",
    secret: cfg.secret,
    baseURL: cfg.baseURL,
    basePath: "/auth",
    trustedOrigins: cfg.trustedOrigins,
    database: drizzleAdapter(cfg.db, {
      provider: "pg",
      // O driver HTTP da Neon não suporta transações interativas.
      transaction: false,
      schema: {
        user: schema.user,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
        rateLimit: schema.rateLimit,
      },
    }),
    user: {
      additionalFields: {
        locale: {
          type: "string",
          required: false,
          defaultValue: "pt-PT",
          input: true,
        },
      },
    },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        const u = user as typeof user & { locale?: string };
        await cfg.sendEmail(buildEmail("reset", u.email, u.name, url, u.locale ?? "pt-PT"));
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      expiresIn: 60 * 60 * 24,
      sendVerificationEmail: async ({ user, url }) => {
        const u = user as typeof user & { locale?: string };
        await cfg.sendEmail(buildEmail("verify", u.email, u.name, url, u.locale ?? "pt-PT"));
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },
    rateLimit: {
      enabled: cfg.rateLimit ?? true,
      storage: "database",
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 60, max: 3 },
        "/request-password-reset": { window: 60, max: 3 },
        "/send-verification-email": { window: 60, max: 3 },
      },
    },
    advanced: {
      cookiePrefix: "nutaveo",
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
    },
    telemetry: { enabled: false },
    databaseHooks: {
      user: {
        create: {
          // Só idiomas conhecidos; qualquer outro valor passa a pt-PT.
          before: async (data) => {
            const locale = (data as { locale?: string }).locale;
            return { data: { ...data, locale: locale && (locales as readonly string[]).includes(locale) ? locale : "pt-PT" } };
          },
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
