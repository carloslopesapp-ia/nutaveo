/** Monta a API completa sobre uma base Postgres em memória (PGlite), sem tocar no Neon. */
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { createApp } from "../src/app";
import { createAuth } from "../src/auth";
import type { Db } from "../src/db/client";
import * as schema from "../src/db/schema";
import type { Email } from "../src/email";
import { fakeProvider } from "../src/payments/fake";

export const ORIGIN = "http://localhost:5173";
export const HEALTH_KEY = btoa(String.fromCharCode(...new Uint8Array(32).map((_, i) => i + 1)));

export async function setup() {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: new URL("../migrations", import.meta.url).pathname });
  const outbox: Email[] = [];
  const auth = createAuth({
    db: db as unknown as Db,
    secret: "test-secret-test-secret-test-secret-123",
    baseURL: "http://localhost:8787",
    trustedOrigins: [ORIGIN],
    sendEmail: async (e) => {
      outbox.push(e);
    },
    rateLimit: false,
  });
  const payments = fakeProvider("webhook-secret-de-teste");
  const app = createApp(() => ({
    db: db as unknown as Db,
    auth,
    healthKey: HEALTH_KEY,
    allowedOrigins: [ORIGIN],
    payments,
    appOrigin: ORIGIN,
    apiOrigin: "http://localhost:8787",
  }));
  const env = {};

  /** Um "browser" simples: guarda os cookies entre pedidos. */
  function browser() {
    const jar = new Map<string, string>();
    async function req(method: string, path: string, body?: unknown) {
      const headers: Record<string, string> = { Origin: ORIGIN };
      if (body !== undefined) headers["Content-Type"] = "application/json";
      if (jar.size) headers.Cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
      const res = await app.request(
        path,
        { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: "manual" },
        env,
      );
      for (const c of res.headers.getSetCookie()) {
        const [pair] = c.split(";");
        const i = pair!.indexOf("=");
        const k = pair!.slice(0, i);
        const v = pair!.slice(i + 1);
        if (v === "" || /max-age=0/i.test(c)) jar.delete(k);
        else jar.set(k, v);
      }
      return res;
    }
    return { req, jar };
  }

  return { db, client, outbox, app, browser, payments, env };
}

export function linkFrom(email: Email): string {
  const m = email.text.match(/https?:\/\/\S+/);
  if (!m) throw new Error("sem link no email");
  return m[0];
}
