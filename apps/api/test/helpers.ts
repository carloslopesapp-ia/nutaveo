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
import { fakeVision } from "../src/vision/fake";
import { memoryStore } from "../src/storage/photos";
import type { PlateVision } from "../src/vision/types";
import { fakeProductVision, type ProductVision } from "../src/vision/products";
import { memoryCatalog, type ProductCatalog } from "../src/catalog/openfoodfacts";
import { fakeImages, type ImageGenerator } from "../src/ai/images";
import { fakeCost, type CostEstimator } from "../src/ai/cost";

export const ORIGIN = "http://localhost:5173";
export const HEALTH_KEY = btoa(String.fromCharCode(...new Uint8Array(32).map((_, i) => i + 1)));

export async function setup(opts: { vision?: PlateVision | null; productVision?: ProductVision | null; catalog?: ProductCatalog; adminEmails?: string[]; imageGen?: ImageGenerator | null; costEstimator?: CostEstimator | null } = {}) {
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
  const vision = opts.vision === undefined ? fakeVision() : opts.vision;
  const photos = memoryStore();
  const productVision = opts.productVision === undefined ? fakeProductVision() : opts.productVision;
  const catalog = opts.catalog ?? memoryCatalog();
  const imageGen = opts.imageGen === undefined ? fakeImages() : opts.imageGen;
  const costEstimator = opts.costEstimator === undefined ? fakeCost() : opts.costEstimator;
  const app = createApp(() => ({
    db: db as unknown as Db,
    auth,
    healthKey: HEALTH_KEY,
    allowedOrigins: [ORIGIN],
    payments,
    appOrigin: ORIGIN,
    apiOrigin: "http://localhost:8787",
    vision,
    photos,
    productVision,
    catalog,
    adminEmails: opts.adminEmails ?? [],
    imageGen,
    costEstimator,
  }));
  const env = {};

  /** Um "browser" simples: guarda os cookies entre pedidos. */
  function browser() {
    const jar = new Map<string, string>();
    async function req(method: string, path: string, body?: unknown, raw?: { bytes: Uint8Array; type: string }) {
      const headers: Record<string, string> = { Origin: ORIGIN };
      if (body !== undefined) headers["Content-Type"] = "application/json";
      if (raw) headers["Content-Type"] = raw.type;
      if (jar.size) headers.Cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
      const res = await app.request(
        path,
        { method, headers, body: raw ? raw.bytes : body === undefined ? undefined : JSON.stringify(body), redirect: "manual" },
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
    /** Envia uma foto (corpo binário). */
    const upload = (path: string, bytes = new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]), type = "image/jpeg") => req("POST", path, undefined, { bytes, type });
    return { req, jar, upload };
  }

  return { db, client, outbox, app, browser, payments, env, vision, photos, productVision, catalog, imageGen, costEstimator };
}

export function linkFrom(email: Email): string {
  const m = email.text.match(/https?:\/\/\S+/);
  if (!m) throw new Error("sem link no email");
  return m[0];
}
