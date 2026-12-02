// Gera as migrações SQL a partir de src/db/schema.ts: pnpm --filter @nutaveo/api db:generate
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./migrations",
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
});
