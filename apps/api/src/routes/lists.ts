/**
 * Módulo 4: supermercados, lista de interesses e lista de compras.
 * São grátis e não gastam leituras da demo.
 *
 * GET    /me/supermarkets                 os supermercados da pessoa
 * POST   /me/supermarkets       { name }  cria (ou devolve o que já existe com esse nome)
 * DELETE /me/supermarkets/:id             apaga (os interesses ficam, sem supermercado)
 *
 * GET    /me/interests                    lista de interesses
 * POST   /me/interests          { name, priceMinor?, supermarketId?, supermarketName?, readingId? }
 * PATCH  /me/interests/:id      { name?, priceMinor?, supermarketId?, supermarketName? }
 * PUT    /me/interests/:id/photo          foto (corpo = imagem)
 * GET    /me/interests/:id/photo
 * DELETE /me/interests/:id
 *
 * GET    /me/shopping                     lista de compras
 * POST   /me/shopping           { text } ou { interestId }
 * PATCH  /me/shopping/:id       { done?, text? }
 * POST   /me/shopping/batch     { texts: string[] }  junta vários (ex.: ingredientes de uma receita), sem repetir o que já está por comprar
 * DELETE /me/shopping/:id
 * DELETE /me/shopping?done=true           limpa o que já foi comprado (sem ?done apaga tudo)
 */
import { Hono, type Context } from "hono";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { PRODUCT_LIMITS, RECIPE_LIMITS, markets, photoTypes, type InterestItem, type PhotoType, type ShoppingItem, type Supermarket } from "@nutaveo/domain";
import type { AppEnv } from "../context";
import type { Db } from "../db/client";
import { schema } from "../db/client";
import { requireSession } from "../session";
import { userCountry } from "../services/billing";
import { photoKey } from "../storage/photos";

const { supermarket, interestItem, shoppingItem, productReading } = schema;
type C = Context<AppEnv>;
const newId = (p: string) => `${p}_${crypto.randomUUID().replace(/-/g, "")}`;
const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const nameKey = (s: string) => clean(s).toLowerCase();

async function count(db: Db, table: typeof interestItem | typeof shoppingItem | typeof supermarket, userId: string) {
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(table).where(eq(table.userId, userId));
  return Number(r?.n ?? 0);
}

// ---------- Supermercados ----------

export const supermarkets = new Hono<AppEnv>();
supermarkets.use("*", requireSession);

async function listSupermarkets(db: Db, userId: string): Promise<Supermarket[]> {
  return db.select({ id: supermarket.id, name: supermarket.name }).from(supermarket).where(eq(supermarket.userId, userId)).orderBy(asc(supermarket.nameKey));
}

/** Cria o supermercado, ou devolve o que já existe com o mesmo nome ("Continente" = "continente"). */
async function ensureSupermarket(db: Db, userId: string, name: string): Promise<Supermarket | "limit"> {
  const key = nameKey(name);
  const [existing] = await db.select().from(supermarket).where(and(eq(supermarket.userId, userId), eq(supermarket.nameKey, key)));
  if (existing) return { id: existing.id, name: existing.name };
  if ((await count(db, supermarket, userId)) >= PRODUCT_LIMITS.maxSupermarkets) return "limit";
  const [row] = await db
    .insert(supermarket)
    .values({ id: newId("sup"), userId, name: clean(name), nameKey: key })
    .onConflictDoNothing()
    .returning();
  if (row) return { id: row.id, name: row.name };
  const [again] = await db.select().from(supermarket).where(and(eq(supermarket.userId, userId), eq(supermarket.nameKey, key)));
  return { id: again!.id, name: again!.name };
}

const nameField = z.string().transform(clean).pipe(z.string().min(1).max(60));

supermarkets.get("/", async (c) => c.json(await listSupermarkets(c.var.db, c.var.userId)));

supermarkets.post("/", async (c) => {
  const parsed = z.object({ name: nameField }).safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "invalid" }, 400);
  const s = await ensureSupermarket(c.var.db, c.var.userId, parsed.data.name);
  if (s === "limit") return c.json({ error: "list_limit" }, 409);
  return c.json(s, 201);
});

supermarkets.delete("/:id", async (c) => {
  await c.var.db.delete(supermarket).where(and(eq(supermarket.id, c.req.param("id")), eq(supermarket.userId, c.var.userId)));
  return c.json({ ok: true });
});

// ---------- Interesses ----------

export const interests = new Hono<AppEnv>();
interests.use("*", requireSession);

type InterestRow = typeof interestItem.$inferSelect;

async function interestViews(db: Db, userId: string, rows: InterestRow[]): Promise<InterestItem[]> {
  const sups = new Map((await listSupermarkets(db, userId)).map((s) => [s.id, s]));
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    priceMinor: r.priceMinor,
    currency: r.currency,
    supermarket: r.supermarketId ? (sups.get(r.supermarketId) ?? null) : null,
    hasPhoto: Boolean(r.photoKey),
    readingId: r.readingId,
    createdAt: r.createdAt.toISOString(),
  }));
}

async function ownInterest(c: C, id: string) {
  const [row] = await c.var.db
    .select()
    .from(interestItem)
    .where(and(eq(interestItem.id, id), eq(interestItem.userId, c.var.userId)));
  return row ?? null;
}

const interestInput = z.object({
  name: nameField.optional(),
  /** Preço em cêntimos (ex.: 7,49 € = 749). null tira o preço. */
  priceMinor: z.number().int().min(0).max(10_000_000).nullable().optional(),
  supermarketId: z.string().max(60).nullable().optional(),
  /** Nome de um supermercado novo, criado na mesma janela. */
  supermarketName: nameField.optional(),
  readingId: z.string().max(60).optional(),
});

/** Resolve o supermercado escolhido (existente da pessoa ou novo pelo nome). undefined = não mexer. */
async function resolveSupermarket(c: C, input: z.infer<typeof interestInput>): Promise<string | null | undefined | "invalid" | "limit"> {
  if (input.supermarketName) {
    const s = await ensureSupermarket(c.var.db, c.var.userId, input.supermarketName);
    return s === "limit" ? "limit" : s.id;
  }
  if (input.supermarketId === null) return null;
  if (input.supermarketId === undefined) return undefined;
  const [s] = await c.var.db
    .select({ id: supermarket.id })
    .from(supermarket)
    .where(and(eq(supermarket.id, input.supermarketId), eq(supermarket.userId, c.var.userId)));
  return s ? s.id : "invalid";
}

interests.get("/", async (c) => {
  const rows = await c.var.db.select().from(interestItem).where(eq(interestItem.userId, c.var.userId)).orderBy(desc(interestItem.createdAt));
  return c.json(await interestViews(c.var.db, c.var.userId, rows));
});

interests.post("/", async (c) => {
  const { db, userId, photos } = c.var;
  const parsed = interestInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success || !parsed.data.name) return c.json({ error: "invalid" }, 400);
  if ((await count(db, interestItem, userId)) >= PRODUCT_LIMITS.maxListItems) return c.json({ error: "list_limit" }, 409);
  const supId = await resolveSupermarket(c, parsed.data);
  if (supId === "invalid") return c.json({ error: "invalid" }, 400);
  if (supId === "limit") return c.json({ error: "list_limit" }, 409);

  const id = newId("int");
  let key: string | null = null;
  let readingId: string | null = null;
  // Veio de uma leitura: leva a foto dela (cópia: a da leitura apaga-se aos 30 dias, esta fica).
  if (parsed.data.readingId) {
    const [r] = await db
      .select({ id: productReading.id, photoKey: productReading.photoKey })
      .from(productReading)
      .where(and(eq(productReading.id, parsed.data.readingId), eq(productReading.userId, userId)));
    if (!r) return c.json({ error: "invalid" }, 400);
    readingId = r.id;
    const file = r.photoKey ? await photos.get(r.photoKey) : null;
    if (file) {
      key = photoKey(userId, id);
      const bytes = file.body instanceof Uint8Array ? file.body : new Uint8Array(await new Response(file.body).arrayBuffer());
      await photos.put(key, bytes, file.type);
    }
  }
  const currency = markets[await userCountry(db, userId)].currency;
  const [row] = await db
    .insert(interestItem)
    .values({
      id,
      userId,
      name: parsed.data.name,
      priceMinor: parsed.data.priceMinor ?? null,
      currency: parsed.data.priceMinor == null ? null : currency,
      supermarketId: supId ?? null,
      photoKey: key,
      readingId,
    })
    .returning();
  const [view] = await interestViews(db, userId, [row!]);
  return c.json(view, 201);
});

interests.patch("/:id", async (c) => {
  const row = await ownInterest(c, c.req.param("id"));
  if (!row) return c.json({ error: "not_found" }, 404);
  const parsed = interestInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "invalid" }, 400);
  const supId = await resolveSupermarket(c, parsed.data);
  if (supId === "invalid") return c.json({ error: "invalid" }, 400);
  if (supId === "limit") return c.json({ error: "list_limit" }, 409);
  const set: Partial<typeof interestItem.$inferInsert> = {};
  if (parsed.data.name) set.name = parsed.data.name;
  if (parsed.data.priceMinor !== undefined) {
    set.priceMinor = parsed.data.priceMinor;
    set.currency = parsed.data.priceMinor === null ? null : (row.currency ?? markets[await userCountry(c.var.db, c.var.userId)].currency);
  }
  if (supId !== undefined) set.supermarketId = supId;
  if (Object.keys(set).length === 0) return c.json({ error: "invalid" }, 400);
  const [updated] = await c.var.db.update(interestItem).set(set).where(eq(interestItem.id, row.id)).returning();
  const [view] = await interestViews(c.var.db, c.var.userId, [updated!]);
  return c.json(view);
});

interests.put("/:id/photo", async (c) => {
  const row = await ownInterest(c, c.req.param("id"));
  if (!row) return c.json({ error: "not_found" }, 404);
  const type = (c.req.header("Content-Type") ?? "").split(";")[0]!.trim() as PhotoType;
  if (!photoTypes.includes(type)) return c.json({ error: "invalid_photo" }, 415);
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (bytes.length === 0) return c.json({ error: "invalid_photo" }, 400);
  if (bytes.length > PRODUCT_LIMITS.maxPhotoBytes) return c.json({ error: "photo_too_large" }, 413);
  const key = photoKey(c.var.userId, row.id);
  await c.var.photos.put(key, bytes, type);
  const [updated] = await c.var.db.update(interestItem).set({ photoKey: key }).where(eq(interestItem.id, row.id)).returning();
  const [view] = await interestViews(c.var.db, c.var.userId, [updated!]);
  return c.json(view);
});

interests.get("/:id/photo", async (c) => {
  const row = await ownInterest(c, c.req.param("id"));
  if (!row?.photoKey) return c.json({ error: "not_found" }, 404);
  const file = await c.var.photos.get(row.photoKey);
  if (!file) return c.json({ error: "not_found" }, 404);
  return new Response(file.body, { headers: { "Content-Type": file.type, "Cache-Control": "private, max-age=3600" } });
});

interests.delete("/:id", async (c) => {
  const row = await ownInterest(c, c.req.param("id"));
  if (!row) return c.json({ error: "not_found" }, 404);
  if (row.photoKey) await c.var.photos.delete([row.photoKey]);
  await c.var.db.delete(interestItem).where(eq(interestItem.id, row.id));
  return c.json({ ok: true });
});

// ---------- Lista de compras ----------

export const shopping = new Hono<AppEnv>();
shopping.use("*", requireSession);

async function shoppingViews(c: C): Promise<ShoppingItem[]> {
  const { db, userId } = c.var;
  const rows = await db.select().from(shoppingItem).where(eq(shoppingItem.userId, userId)).orderBy(asc(shoppingItem.done), desc(shoppingItem.createdAt));
  const ints = await db.select().from(interestItem).where(eq(interestItem.userId, userId));
  const views = new Map((await interestViews(db, userId, ints)).map((i) => [i.id, i]));
  return rows.map((r) => ({
    id: r.id,
    text: r.text,
    done: r.done,
    interest: r.interestId ? (views.get(r.interestId) ?? null) : null,
    createdAt: r.createdAt.toISOString(),
  }));
}

shopping.get("/", async (c) => c.json(await shoppingViews(c)));

const shoppingInput = z.union([
  z.object({ text: z.string().transform(clean).pipe(z.string().min(1).max(120)) }),
  z.object({ interestId: z.string().max(60) }),
]);

shopping.post("/", async (c) => {
  const { db, userId } = c.var;
  const parsed = shoppingInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "invalid" }, 400);
  if ((await count(db, shoppingItem, userId)) >= PRODUCT_LIMITS.maxListItems) return c.json({ error: "list_limit" }, 409);
  let text: string;
  let interestId: string | null = null;
  if ("interestId" in parsed.data) {
    const row = await ownInterest(c, parsed.data.interestId);
    if (!row) return c.json({ error: "invalid" }, 400);
    text = row.name;
    interestId = row.id;
  } else {
    text = parsed.data.text;
  }
  const id = newId("shp");
  await db.insert(shoppingItem).values({ id, userId, text, interestId });
  return c.json((await shoppingViews(c)).find((i) => i.id === id), 201);
});

const batchInput = z.object({ texts: z.array(z.string().transform(clean).pipe(z.string().min(1).max(120))).min(1).max(RECIPE_LIMITS.maxShoppingBatch) });

/** Junta vários itens de uma vez. O que já está na lista por comprar (mesmo texto) não se repete. */
shopping.post("/batch", async (c) => {
  const { db, userId } = c.var;
  const parsed = batchInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "invalid" }, 400);
  const open = await db.select({ text: shoppingItem.text }).from(shoppingItem).where(and(eq(shoppingItem.userId, userId), eq(shoppingItem.done, false)));
  const seen = new Set(open.map((r) => nameKey(r.text)));
  const fresh: string[] = [];
  for (const text of parsed.data.texts) {
    if (!seen.has(nameKey(text))) {
      seen.add(nameKey(text));
      fresh.push(text);
    }
  }
  if ((await count(db, shoppingItem, userId)) + fresh.length > PRODUCT_LIMITS.maxListItems) return c.json({ error: "list_limit" }, 409);
  if (fresh.length) await db.insert(shoppingItem).values(fresh.map((text) => ({ id: newId("shp"), userId, text })));
  return c.json({ added: fresh.length, skipped: parsed.data.texts.length - fresh.length }, 201);
});

const shoppingPatch = z.object({ done: z.boolean().optional(), text: z.string().transform(clean).pipe(z.string().min(1).max(120)).optional() });

shopping.patch("/:id", async (c) => {
  const parsed = shoppingPatch.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success || Object.keys(parsed.data).length === 0) return c.json({ error: "invalid" }, 400);
  const [row] = await c.var.db
    .update(shoppingItem)
    .set(parsed.data)
    .where(and(eq(shoppingItem.id, c.req.param("id")), eq(shoppingItem.userId, c.var.userId)))
    .returning();
  if (!row) return c.json({ error: "not_found" }, 404);
  return c.json((await shoppingViews(c)).find((i) => i.id === row.id));
});

shopping.delete("/:id", async (c) => {
  await c.var.db.delete(shoppingItem).where(and(eq(shoppingItem.id, c.req.param("id")), eq(shoppingItem.userId, c.var.userId)));
  return c.json({ ok: true });
});

shopping.delete("/", async (c) => {
  const onlyDone = c.req.query("done") === "true";
  await c.var.db
    .delete(shoppingItem)
    .where(onlyDone ? and(eq(shoppingItem.userId, c.var.userId), eq(shoppingItem.done, true)) : eq(shoppingItem.userId, c.var.userId));
  return c.json({ ok: true });
});
