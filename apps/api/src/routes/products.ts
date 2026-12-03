/**
 * Módulo 4: leitura de produtos no supermercado.
 *
 * POST   /me/products/fresh          foto de um fresco → nutrientes da tabela oficial (por 100 g)
 * POST   /me/products/barcode        { code } (número ou texto do QR) → Open Food Facts
 * POST   /me/products/label          foto do rótulo (?barcode=…) → a IA lê a tabela e os ingredientes
 * POST   /me/products/:id/expiry     foto da data de validade → { date, kind } guardados na leitura
 * PATCH  /me/products/:id            { expiry: { date, kind } | null } e/ou { food: { source, code } }
 * GET    /me/products/foods?q=…&id=  procurar outro alimento nas tabelas (botão "Não é isto?")
 * GET    /me/products                histórico (?kind=fresh|packaged, ?before=)
 * GET    /me/products/:id            leitura completa com conselhos
 * GET    /me/products/:id/photo      a foto (enquanto não passar o prazo)
 * DELETE /me/products/:id  e  /me/products
 *
 * Só conta para a demo uma leitura bem-sucedida. A foto da validade não gasta.
 */
import { Hono, type Context } from "hono";
import { and, desc, eq, lt } from "drizzle-orm";
import { z } from "zod";
import { isLocale, defaultLocale, type Locale } from "@nutaveo/i18n";
import { PRODUCT_LIMITS, expiryKinds, fillNutrientGaps, foodTablesFor, isIsoDate, photoTypes, type Nutrients, type PhotoType } from "@nutaveo/domain";
import type { AppEnv } from "../context";
import { schema } from "../db/client";
import { requireSession } from "../session";
import { billingState, canRead, recordReading, userCountry } from "../services/billing";
import { getFood, productsLast24h, searchFoods, toProductSummary, toProductView } from "../services/products";
import { photoKey } from "../storage/photos";
import { barcodeFromQr, isValidBarcode } from "../catalog/openfoodfacts";

const { productReading, user } = schema;

export const products = new Hono<AppEnv>();
products.use("*", requireSession);

type C = Context<AppEnv>;
const newId = () => `prd_${crypto.randomUUID().replace(/-/g, "")}`;

async function locale(c: C): Promise<Locale> {
  const [u] = await c.var.db.select({ locale: user.locale }).from(user).where(eq(user.id, c.var.userId));
  return u && isLocale(u.locale) ? u.locale : defaultLocale;
}

async function readPhoto(c: C): Promise<{ bytes: Uint8Array; type: PhotoType } | Response> {
  const type = (c.req.header("Content-Type") ?? "").split(";")[0]!.trim() as PhotoType;
  if (!photoTypes.includes(type)) return c.json({ error: "invalid_photo" }, 415);
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (bytes.length === 0) return c.json({ error: "invalid_photo" }, 400);
  if (bytes.length > PRODUCT_LIMITS.maxPhotoBytes) return c.json({ error: "photo_too_large" }, 413);
  return { bytes, type };
}

/** Porta do Módulo 1 (demo ou assinatura) + limite diário dos assinantes. null = pode ler. */
async function gate(c: C): Promise<Response | null> {
  const { db, userId } = c.var;
  if (!(await canRead(db, userId, "product"))) return c.json({ error: "demo_exhausted" }, 402);
  if ((await billingState(db, userId)).subscription.active && (await productsLast24h(db, userId)) >= PRODUCT_LIMITS.dailyForSubscribers) {
    return c.json({ error: "daily_limit" }, 429);
  }
  return null;
}

async function save(c: C, values: Omit<typeof productReading.$inferInsert, "userId">, photo?: { bytes: Uint8Array; type: string }) {
  const { db, userId, photos } = c.var;
  let key: string | null = null;
  if (photo) {
    key = photoKey(userId, values.id);
    await photos.put(key, photo.bytes, photo.type);
  }
  const [row] = await db.insert(productReading).values({ ...values, userId, photoKey: key }).returning();
  await recordReading(db, userId, "product");
  return c.json(await toProductView(db, c.var.healthKey, row!), 201);
}

products.post("/fresh", async (c) => {
  const vision = c.var.productVision;
  if (!vision) return c.json({ error: "vision_unavailable" }, 503);
  const photo = await readPhoto(c);
  if (photo instanceof Response) return photo;
  const blocked = await gate(c);
  if (blocked) return blocked;

  let a;
  try {
    a = await vision.fresh(photo, await locale(c));
  } catch (e) {
    console.error("leitura de fresco falhou", e);
    return c.json({ error: "vision_error" }, 502);
  }
  if (!a.isFood) return c.json({ error: "not_food" }, 422);

  // Procura na tabela do país (se autorizada), depois CoFID e USDA. Sem resultado: estimativa da IA.
  const sources = foodTablesFor(await userCountry(c.var.db, c.var.userId));
  const [match] = await searchFoods(c.var.db, sources, [...a.searchTerms, a.name], 1);
  return save(
    c,
    {
      id: newId(),
      kind: "fresh",
      name: a.name,
      detail: match?.name ?? null,
      isDrink: a.isDrink,
      source: match?.source ?? "estimate",
      foodCode: match?.code ?? null,
      per100g: JSON.stringify(match ? fillNutrientGaps(match.per100g, a.estimatePer100g) : a.estimatePer100g),
      searchTerms: JSON.stringify([...a.searchTerms, a.name]),
      allergens: JSON.stringify(a.allergens),
      model: vision.model,
    },
    photo,
  );
});

const barcodeInput = z.object({ code: z.string().trim().min(1).max(500) });

products.post("/barcode", async (c) => {
  const parsed = barcodeInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "invalid" }, 400);
  const code = barcodeFromQr(parsed.data.code);
  // QR que só tem o site da marca: pedimos o código de barras ou o rótulo.
  if (!code) return c.json({ error: "qr_without_barcode" }, 422);
  if (!isValidBarcode(code)) return c.json({ error: "invalid_barcode" }, 400);
  const blocked = await gate(c);
  if (blocked) return blocked;

  const lang = (await locale(c)).slice(0, 2);
  let p;
  try {
    p = await c.var.catalog.lookup(code, lang);
  } catch (e) {
    console.error("open food facts falhou", e);
    return c.json({ error: "catalog_error", barcode: code }, 502);
  }
  // Sem produto ou sem tabela nutricional: a app pede a foto do rótulo (não gasta leitura).
  if (!p) return c.json({ error: "barcode_not_found", barcode: code }, 404);
  if (!p.per100g) return c.json({ error: "barcode_no_nutrition", barcode: code, name: p.name }, 404);
  return save(c, {
    id: newId(),
    kind: "packaged",
    name: p.name,
    brand: p.brand,
    barcode: code,
    detail: p.quantity,
    isDrink: p.isDrink,
    source: "off",
    per100g: JSON.stringify(p.per100g),
    ingredients: p.ingredients,
    allergens: JSON.stringify(p.allergens),
    additives: JSON.stringify(p.additives),
    nutriScore: p.nutriScore,
  });
});

products.post("/label", async (c) => {
  const vision = c.var.productVision;
  if (!vision) return c.json({ error: "vision_unavailable" }, 503);
  const photo = await readPhoto(c);
  if (photo instanceof Response) return photo;
  const blocked = await gate(c);
  if (blocked) return blocked;

  let a;
  try {
    a = await vision.label(photo, await locale(c));
  } catch (e) {
    console.error("leitura de rótulo falhou", e);
    return c.json({ error: "vision_error" }, 502);
  }
  if (!a.isProduct) return c.json({ error: "not_food" }, 422);
  if (!a.per100g) return c.json({ error: "no_nutrition_table" }, 422);
  const fromQuery = c.req.query("barcode") ?? "";
  const barcode = isValidBarcode(fromQuery) ? fromQuery : a.barcode && isValidBarcode(a.barcode) ? a.barcode : null;
  return save(
    c,
    {
      id: newId(),
      kind: "packaged",
      name: a.name,
      brand: a.brand,
      barcode,
      isDrink: a.isDrink,
      source: "label",
      per100g: JSON.stringify(a.per100g),
      ingredients: a.ingredients,
      allergens: JSON.stringify(a.allergens),
      additives: JSON.stringify(a.additives),
      model: vision.model,
    },
    photo,
  );
});

async function own(c: C, id: string) {
  const [row] = await c.var.db
    .select()
    .from(productReading)
    .where(and(eq(productReading.id, id), eq(productReading.userId, c.var.userId)));
  return row ?? null;
}

products.get("/foods", async (c) => {
  const q = (c.req.query("q") ?? "").trim().slice(0, 80);
  const sources = foodTablesFor(await userCountry(c.var.db, c.var.userId));
  let terms = q ? [q] : [];
  const id = c.req.query("id");
  if (!q && id) {
    const row = await own(c, id);
    terms = row?.searchTerms ? (JSON.parse(row.searchTerms) as string[]) : row ? [row.name] : [];
  }
  return c.json(terms.length ? await searchFoods(c.var.db, sources, terms, 10) : []);
});

/** Data da validade: não gasta leitura. A foto não se guarda (só serve para ler a data). */
products.post("/:id/expiry", async (c) => {
  const vision = c.var.productVision;
  if (!vision) return c.json({ error: "vision_unavailable" }, 503);
  const row = await own(c, c.req.param("id"));
  if (!row) return c.json({ error: "not_found" }, 404);
  const photo = await readPhoto(c);
  if (photo instanceof Response) return photo;
  const today = c.req.query("today");
  let a;
  try {
    a = await vision.expiry(photo, today && isIsoDate(today) ? today : new Date().toISOString().slice(0, 10));
  } catch (e) {
    console.error("leitura de validade falhou", e);
    return c.json({ error: "vision_error" }, 502);
  }
  if (!a.found || !a.date) return c.json({ error: "no_date" }, 422);
  const [updated] = await c.var.db
    .update(productReading)
    .set({ expiryDate: a.date, expiryKind: a.kind })
    .where(eq(productReading.id, row.id))
    .returning();
  return c.json(await toProductView(c.var.db, c.var.healthKey, updated!));
});

const patchInput = z.object({
  expiry: z.object({ date: z.string().refine(isIsoDate), kind: z.enum(expiryKinds) }).nullable().optional(),
  food: z.object({ source: z.string().max(10), code: z.string().max(40) }).optional(),
});

products.patch("/:id", async (c) => {
  const row = await own(c, c.req.param("id"));
  if (!row) return c.json({ error: "not_found" }, 404);
  const parsed = patchInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "invalid" }, 400);
  const set: Partial<typeof productReading.$inferInsert> = {};
  if (parsed.data.expiry !== undefined) {
    set.expiryDate = parsed.data.expiry?.date ?? null;
    set.expiryKind = parsed.data.expiry?.kind ?? null;
  }
  if (parsed.data.food) {
    // Só frescos, e só tabelas autorizadas no país da pessoa.
    const sources = foodTablesFor(await userCountry(c.var.db, c.var.userId)) as string[];
    if (row.kind !== "fresh" || !sources.includes(parsed.data.food.source)) return c.json({ error: "invalid" }, 400);
    const food = await getFood(c.var.db, parsed.data.food.source, parsed.data.food.code);
    if (!food) return c.json({ error: "invalid" }, 400);
    // Buracos da tabela nova: ficam os valores que a leitura já tinha para este produto.
    const per100g = fillNutrientGaps(food.per100g, JSON.parse(row.per100g) as Nutrients);
    Object.assign(set, { source: food.source, foodCode: food.code, detail: food.name, per100g: JSON.stringify(per100g) });
  }
  if (Object.keys(set).length === 0) return c.json({ error: "invalid" }, 400);
  const [updated] = await c.var.db.update(productReading).set(set).where(eq(productReading.id, row.id)).returning();
  return c.json(await toProductView(c.var.db, c.var.healthKey, updated!));
});

products.get("/", async (c) => {
  const before = c.req.query("before");
  const kind = c.req.query("kind");
  const conds = [eq(productReading.userId, c.var.userId)];
  if (before && !Number.isNaN(Date.parse(before))) conds.push(lt(productReading.createdAt, new Date(before)));
  if (kind === "fresh" || kind === "packaged") conds.push(eq(productReading.kind, kind));
  const rows = await c.var.db.select().from(productReading).where(and(...conds)).orderBy(desc(productReading.createdAt)).limit(30);
  return c.json(rows.map(toProductSummary));
});

products.get("/:id", async (c) => {
  const row = await own(c, c.req.param("id"));
  if (!row) return c.json({ error: "not_found" }, 404);
  return c.json(await toProductView(c.var.db, c.var.healthKey, row));
});

products.get("/:id/photo", async (c) => {
  const row = await own(c, c.req.param("id"));
  if (!row?.photoKey) return c.json({ error: "not_found" }, 404);
  const file = await c.var.photos.get(row.photoKey);
  if (!file) return c.json({ error: "not_found" }, 404);
  return new Response(file.body, { headers: { "Content-Type": file.type, "Cache-Control": "private, max-age=3600" } });
});

products.delete("/:id", async (c) => {
  const row = await own(c, c.req.param("id"));
  if (!row) return c.json({ error: "not_found" }, 404);
  if (row.photoKey) await c.var.photos.delete([row.photoKey]);
  await c.var.db.delete(productReading).where(eq(productReading.id, row.id));
  return c.json({ ok: true });
});

products.delete("/", async (c) => {
  const rows = await c.var.db
    .select({ photoKey: productReading.photoKey })
    .from(productReading)
    .where(eq(productReading.userId, c.var.userId));
  const keys = rows.flatMap((r) => (r.photoKey ? [r.photoKey] : []));
  if (keys.length) await c.var.photos.delete(keys);
  await c.var.db.delete(productReading).where(eq(productReading.userId, c.var.userId));
  return c.json({ ok: true });
});
