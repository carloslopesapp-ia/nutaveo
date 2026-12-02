/**
 * Tabelas da base de dados (Neon, Frankfurt).
 *
 * As 5 primeiras são do Better Auth (login). As restantes são da Nutaveo.
 * Dados de saúde (categoria especial do RGPD) vivem só em `health_profile`,
 * cifrados. Apagar um utilizador apaga tudo em cascata.
 */
import { bigint, boolean, index, integer, pgEnum, pgTable, real, serial, text, timestamp } from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

// ---------- Better Auth ----------

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  /** Idioma dos emails (pt-PT, pt-BR, es-ES, en-GB, en-US). */
  locale: text("locale").notNull().default("pt-PT"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("session_user_id_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("account_user_id_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

/** Limite de tentativas (ex.: 3 tentativas de login por 10 s) partilhado entre Workers. */
export const rateLimit = pgTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

// ---------- Nutaveo ----------

export const sexEnum = pgEnum("sex", ["female", "male", "unspecified"]);
export const activityEnum = pgEnum("activity_level", ["sedentary", "light", "moderate", "active", "very_active"]);
export const dietEnum = pgEnum("diet", ["omnivore", "pescatarian", "vegetarian", "vegan"]);
export const consentTypeEnum = pgEnum("consent_type", ["terms", "health_data", "marketing"]);

/** Perfil pessoal e corporal. Não contém doenças (essas estão em health_profile). */
export const profile = pgTable("profile", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  displayName: text("display_name"),
  /** Só o ano (minimização de dados): chega para a idade e para cálculos. */
  birthYear: integer("birth_year"),
  sex: sexEnum("sex"),
  /** Mercado: PT, ES, BR, GB, US. */
  country: text("country"),
  heightCm: integer("height_cm"),
  weightKg: real("weight_kg"),
  activityLevel: activityEnum("activity_level"),
  diet: dietEnum("diet"),
  updatedAt: updatedAt(),
});

/**
 * Dados de saúde, cifrados com AES-GCM (chave HEALTH_DATA_KEY, fora da base de dados).
 * Só existe enquanto houver consentimento "health_data" ativo.
 */
export const healthProfile = pgTable("health_profile", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  ciphertext: text("ciphertext").notNull(),
  keyVersion: integer("key_version").notNull().default(1),
  updatedAt: updatedAt(),
});

/** Histórico de consentimentos: cada mudança é uma linha nova (prova exigida pelo RGPD). */
export const consent = pgTable(
  "consent",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    type: consentTypeEnum("type").notNull(),
    /** Versão do texto aceite (ex.: "2026-12-02"). */
    version: text("version").notNull(),
    granted: boolean("granted").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("consent_user_type_idx").on(t.userId, t.type)],
);

/** Registo de ações sensíveis. Sem dados de saúde; ao apagar a conta fica anónimo. */
export const auditLog = pgTable("audit_log", {
  id: serial("id").primaryKey(),
  userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  createdAt: createdAt(),
});
