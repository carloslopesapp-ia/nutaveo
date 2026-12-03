/**
 * Módulo 7: desperdício alimentar.
 *
 * Artigos "aproveitar em vez de deitar fora":
 *   GET  /me/waste/articles                   lista (energia por porção, alergénios, avisos do perfil)
 *   GET  /me/waste/articles/:slug             artigo completo (nutrientes, comparação, avisos)
 *   GET  /waste/:slug/before | /after         imagens públicas (R2: waste/<slug>-before|after.webp|jpg)
 *
 * O frigorífico e a despensa por foto (as fotos NÃO se guardam; só a lista de alimentos):
 *   POST   /me/waste/scans?area=fridge|pantry[&scan=<id>]   foto (corpo = imagem) → leitura. Com &scan junta ao que já existe.
 *   GET    /me/waste/scans                    histórico (resumos)
 *   GET    /me/waste/scans/:id                lista, receitas da Nutaveo que já dá para fazer, artigos, receitas propostas
 *   PUT    /me/waste/scans/:id/items          { items: [{ name, key?, qty?, useSoon?, area? }] } substitui a lista
 *   POST   /me/waste/scans/:id/recipes        { count: 1 | 2 | 3 } pede receitas à IA
 *   DELETE /me/waste/scans/:id | /me/waste/scans
 *
 * Os dados de saúde nunca saem da API: só servem para calcular os avisos (como nos Módulos 3 e 5).
 */
import { Hono, type Context } from "hono";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { defaultLocale, isLocale, type Locale } from "@nutaveo/i18n";
import {
  PRODUCT_LIMITS,
  WASTE_LIMITS,
  cleanItemName,
  ingredientKeys,
  isPantryArea,
  isWasteCategory,
  pantryAreas,
  photoTypes,
  wasteArticleBySlug,
  wasteArticles,
  type IngredientKey,
  type PantryArea,
  type PantryItem,
  type PhotoType,
} from "@nutaveo/domain";
import type { AppEnv } from "../context";
import { schema } from "../db/client";
import { requireSession } from "../session";
import { billingState, canRead, recordReading, userCountry } from "../services/billing";
import { healthIfConsented } from "../services/plates";
import { loadRecipeFoods } from "../services/recipes";
import {
  buildRecipe,
  itemId,
  listScans,
  mergeItems,
  parseItems,
  recipeRunsLast24h,
  scansLast24h,
  toScanSummary,
  toScanView,
  toWasteSummary,
  toWasteView,
  trimScans,
  type StoredRecipe,
} from "../services/waste";

const { wasteScan, user, profile } = schema;
type C = Context<AppEnv>;

export const wasteRoutes = new Hono<AppEnv>();
wasteRoutes.use("*", requireSession);

async function articleContext(c: C) {
  const { db, userId, healthKey } = c.var;
  const [country, foods, health, [p]] = await Promise.all([
    userCountry(db, userId),
    loadRecipeFoods(db),
    healthIfConsented(db, healthKey, userId),
    db.select({ diet: profile.diet }).from(profile).where(eq(profile.userId, userId)),
  ]);
  return { country, foods, states: new Map(), health, diet: p?.diet ?? null };
}

wasteRoutes.get("/articles", async (c) => {
  const ctx = await articleContext(c);
  const category = c.req.query("category");
  const list = wasteArticles.filter((a) => !category || (isWasteCategory(category) && a.category === category));
  return c.json({ articles: list.map((a) => toWasteSummary(a, ctx)), usedHealthData: ctx.health !== null });
});

wasteRoutes.get("/articles/:slug", async (c) => {
  const def = wasteArticleBySlug(c.req.param("slug"));
  if (!def) return c.json({ error: "not_found" }, 404);
  return c.json(await toWasteView(c.var.db, def, await articleContext(c)));
});

// ---------- Despensa ----------

const newScanId = () => `wst_${crypto.randomUUID().replace(/-/g, "")}`;

async function locale(c: C): Promise<Locale> {
  const [u] = await c.var.db.select({ locale: user.locale }).from(user).where(eq(user.id, c.var.userId));
  return u && isLocale(u.locale) ? u.locale : defaultLocale;
}

async function ownScan(c: C, id: string) {
  const [row] = await c.var.db.select().from(wasteScan).where(and(eq(wasteScan.id, id), eq(wasteScan.userId, c.var.userId)));
  return row ?? null;
}

async function scanView(c: C, row: typeof wasteScan.$inferSelect) {
  const { db, userId, healthKey } = c.var;
  const [health, [p]] = await Promise.all([healthIfConsented(db, healthKey, userId), db.select({ diet: profile.diet }).from(profile).where(eq(profile.userId, userId))]);
  return toScanView(row, health, p?.diet ?? null);
}

wasteRoutes.get("/scans", async (c) => c.json((await listScans(c.var.db, c.var.userId)).map(toScanSummary)));

wasteRoutes.post("/scans", async (c) => {
  const { db, userId } = c.var;
  const vision = c.var.productVision;
  if (!vision) return c.json({ error: "vision_unavailable" }, 503);

  const area = c.req.query("area") ?? "fridge";
  if (!isPantryArea(area)) return c.json({ error: "invalid" }, 400);
  const type = (c.req.header("Content-Type") ?? "").split(";")[0]!.trim() as PhotoType;
  if (!photoTypes.includes(type)) return c.json({ error: "invalid_photo" }, 415);
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (bytes.length === 0) return c.json({ error: "invalid_photo" }, 400);
  if (bytes.length > PRODUCT_LIMITS.maxPhotoBytes) return c.json({ error: "photo_too_large" }, 413);

  // Juntar uma foto a uma leitura já feita (ex.: despensa depois do frigorífico) não gasta outra leitura da demo.
  const existingId = c.req.query("scan");
  const existing = existingId ? await ownScan(c, existingId) : null;
  if (existingId && !existing) return c.json({ error: "not_found" }, 404);
  if (existing && existing.photos >= WASTE_LIMITS.maxPhotosPerScan) return c.json({ error: "photo_limit" }, 409);
  if (!existing) {
    if (!(await canRead(db, userId, "product"))) return c.json({ error: "demo_exhausted" }, 402);
    if ((await billingState(db, userId)).subscription.active && (await scansLast24h(db, userId)) >= WASTE_LIMITS.dailyScansForSubscribers) {
      return c.json({ error: "daily_limit" }, 429);
    }
  }

  let a;
  try {
    a = await vision.pantry({ bytes, type }, area, await locale(c));
  } catch (e) {
    console.error("leitura da despensa falhou", e);
    return c.json({ error: "vision_error" }, 502);
  }
  // Sem comida na foto: não guarda nada e não gasta a demo.
  if (!a.isFood) return c.json({ error: "not_food" }, 422);

  if (existing) {
    const items = mergeItems(parseItems(existing), a.items, area);
    const [row] = await db
      .update(wasteScan)
      .set({ items: JSON.stringify(items), photos: existing.photos + 1, updatedAt: new Date() })
      .where(eq(wasteScan.id, existing.id))
      .returning();
    return c.json(await scanView(c, row!));
  }
  const [row] = await db
    .insert(wasteScan)
    .values({ id: newScanId(), userId, items: JSON.stringify(mergeItems([], a.items, area)), photos: 1 })
    .returning();
  await recordReading(db, userId, "product");
  await trimScans(db, userId);
  return c.json(await scanView(c, row!), 201);
});

const keyField = z.string().refine((k): k is IngredientKey => (ingredientKeys as readonly string[]).includes(k));
const itemsInput = z.object({
  items: z
    .array(
      z.object({
        id: z.string().max(60).optional(),
        name: z.string().transform(cleanItemName).pipe(z.string().min(1).max(WASTE_LIMITS.maxNameLength)),
        key: keyField.nullable().optional(),
        qty: z.string().transform((s) => s.trim()).pipe(z.string().max(WASTE_LIMITS.maxQtyLength)).nullable().optional(),
        useSoon: z.boolean().optional(),
        area: z.enum(pantryAreas).optional(),
      }),
    )
    .max(WASTE_LIMITS.maxItems),
});

/** Sem foto (ou com a IA indisponível): a pessoa escreve os alimentos. Não gasta leituras da demo. */
wasteRoutes.post("/scans/manual", async (c) => {
  const parsed = z.object({ items: itemsInput.shape.items.min(1) }).safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "invalid" }, 400);
  const found = parsed.data.items.map((i) => ({ name: i.name, key: null, qty: i.qty || null, useSoon: i.useSoon ?? false }));
  const [row] = await c.var.db
    .insert(wasteScan)
    .values({ id: newScanId(), userId: c.var.userId, items: JSON.stringify(mergeItems([], found, "fridge")), photos: 0 })
    .returning();
  await trimScans(c.var.db, c.var.userId);
  return c.json(await scanView(c, row!), 201);
});

wasteRoutes.get("/scans/:id", async (c) => {
  const row = await ownScan(c, c.req.param("id"));
  return row ? c.json(await scanView(c, row)) : c.json({ error: "not_found" }, 404);
});

wasteRoutes.put("/scans/:id/items", async (c) => {
  const row = await ownScan(c, c.req.param("id"));
  if (!row) return c.json({ error: "not_found" }, 404);
  const parsed = itemsInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "invalid" }, 400);
  const before = new Map(parseItems(row).map((i) => [i.id, i]));
  const seen = new Set<string>();
  const items: PantryItem[] = [];
  for (const i of parsed.data.items) {
    const old = i.id ? before.get(i.id) : undefined;
    const dup = i.name.toLowerCase();
    if (seen.has(dup)) continue;
    seen.add(dup);
    items.push({
      id: old?.id ?? itemId(),
      name: i.name,
      // O tipo do alimento só muda por quem o leu (IA); se a pessoa mudou o nome, deixa de haver ligação.
      key: old && old.name === i.name ? old.key : null,
      area: i.area ?? old?.area ?? ("fridge" satisfies PantryArea),
      qty: i.qty === undefined ? (old?.qty ?? null) : i.qty || null,
      useSoon: i.useSoon ?? old?.useSoon ?? false,
    });
  }
  const [updated] = await c.var.db.update(wasteScan).set({ items: JSON.stringify(items), updatedAt: new Date() }).where(eq(wasteScan.id, row.id)).returning();
  return c.json(await scanView(c, updated!));
});

const MAX_RUNS_PER_SCAN = 10;

wasteRoutes.post("/scans/:id/recipes", async (c) => {
  const { db, userId } = c.var;
  const vision = c.var.productVision;
  if (!vision) return c.json({ error: "vision_unavailable" }, 503);
  const row = await ownScan(c, c.req.param("id"));
  if (!row) return c.json({ error: "not_found" }, 404);
  const parsed = z.object({ count: z.number().int().refine((n) => (WASTE_LIMITS.recipeCounts as readonly number[]).includes(n)) }).safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "invalid" }, 400);
  const items = parseItems(row);
  if (items.length === 0) return c.json({ error: "empty_list" }, 422);

  const previous = row.suggestions ? (JSON.parse(row.suggestions) as { runs: number }).runs : 0;
  if (previous >= MAX_RUNS_PER_SCAN || (await recipeRunsLast24h(db, userId)) >= WASTE_LIMITS.dailyRecipeRuns) return c.json({ error: "daily_limit" }, 429);

  // Para a IA vai só a lista de alimentos e o idioma (nunca o perfil nem os dados de saúde).
  const list = [...items].sort((a, b) => Number(b.useSoon) - Number(a.useSoon)).map((i) => ({ name: i.name, qty: i.qty, useSoon: i.useSoon }));
  let suggested;
  try {
    suggested = await vision.suggest(list, parsed.data.count, await locale(c));
  } catch (e) {
    console.error("receitas da despensa falharam", e);
    return c.json({ error: "vision_error" }, 502);
  }
  if (suggested.length === 0) return c.json({ error: "no_recipes" }, 422);

  const [country, foods] = await Promise.all([userCountry(db, userId), loadRecipeFoods(db)]);
  const recipes: StoredRecipe[] = suggested.map((s) => buildRecipe(s, items, country, foods));
  const [updated] = await db
    .update(wasteScan)
    .set({ suggestions: JSON.stringify({ count: parsed.data.count, runs: previous + 1, recipes }), suggestionsAt: new Date(), updatedAt: new Date() })
    .where(eq(wasteScan.id, row.id))
    .returning();
  return c.json(await scanView(c, updated!));
});

wasteRoutes.delete("/scans/:id", async (c) => {
  const row = await ownScan(c, c.req.param("id"));
  if (!row) return c.json({ error: "not_found" }, 404);
  await c.var.db.delete(wasteScan).where(eq(wasteScan.id, row.id));
  return c.json({ ok: true });
});

wasteRoutes.delete("/scans", async (c) => {
  await c.var.db.delete(wasteScan).where(eq(wasteScan.userId, c.var.userId));
  return c.json({ ok: true });
});

/** Imagens dos artigos (antes: o que ia para o lixo; depois: o produto final). Públicas, como as das receitas. */
export const wasteMedia = new Hono<AppEnv>();
wasteMedia.use("*", async (c, next) => {
  await next();
  c.header("Cross-Origin-Resource-Policy", "cross-origin");
});

wasteMedia.get("/:slug/:which", async (c) => {
  const def = wasteArticleBySlug(c.req.param("slug"));
  const which = c.req.param("which");
  if (!def || (which !== "before" && which !== "after")) return c.json({ error: "not_found" }, 404);
  for (const ext of ["webp", "jpg"]) {
    const file = await c.var.photos.get(`waste/${def.slug}-${which}.${ext}`);
    if (file) return new Response(file.body, { headers: { "Content-Type": file.type, "Cache-Control": "public, max-age=86400" } });
  }
  return c.json({ error: "not_found" }, 404);
});
