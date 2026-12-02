import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

/** Qualquer base Postgres com o nosso esquema (Neon em produção, PGlite nos testes). */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/** Liga ao Neon por HTTP (sem ligações abertas: ideal para Workers). */
export function neonDb(databaseUrl: string): Db {
  return drizzle(neon(databaseUrl), { schema }) as unknown as Db;
}

export { schema };
