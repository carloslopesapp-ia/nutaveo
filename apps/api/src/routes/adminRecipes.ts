/**
 * Painel admin: categorias e receitas por país (CRUD).
 *
 * GET/POST        /admin/recipe-categories            PUT/DELETE /admin/recipe-categories/:id
 * GET/POST        /admin/recipe-meals                 PUT/DELETE /admin/recipe-meals/:id   (Refeições: pequeno-almoço, almoço...)
 * GET             /admin/foods?country=PT&q=arroz     ingredientes: só a tabela oficial desse país
 * GET/POST        /admin/recipes                      GET/PUT/DELETE /admin/recipes/:id
 * POST            /admin/recipes/:id/ingredients      PUT/DELETE .../ingredients/:ingId
 * POST            /admin/recipes/:id/steps            PUT/DELETE .../steps/:stepId    PUT .../steps-order  (body.kind: step | benefit | substitution)
 * PUT/DELETE      /admin/recipes/:id/image            carregar ficheiro / tirar
 * POST            /admin/recipes/:id/image/generate   IA (candidata, só entra com /accept)
 * GET             /admin/recipes/:id/image[?candidate=1]   POST .../image/accept   DELETE .../image/candidate
 * POST/DELETE     /admin/recipes/:id/cost             IA pesquisa os preços no país
 *
 * Regra de ouro: um ingrediente só pode ser da tabela do país da receita (INSA, EFSA, TACO, CoFID ou USDA).
 */
import { Hono } from "hono";
import { and, asc, count, eq, ilike, sql } from "drizzle-orm";
import { z } from "zod";
import { RECIPE_LIMITS_ADMIN, costTotals, countries, matchCostLines, densityOf, difficultyLevels, ingredientUnits, isCountUnit, isIngredientUnit, isTagKey, recipeFoodTable, recipeListKinds, recipeStatuses, toGrams, type AdminCategory, type AdminMeal, type AdminRecipeListItem, type AdminSupermarket, type AdminTag, type CostSource, type Country, type DifficultyLevel, type FoodTableSource, type RecipeListKind, type RecipeStatus } from "@nutaveo/domain";
import { locales, type Locale } from "@nutaveo/i18n";
import { requireAdmin } from "../admin";
import { PriceNotFound } from "../ai/cost";
import type { AppEnv } from "../context";
import { auditLog, recipe, recipeCategory, recipeIngredient, recipeMeal, recipeSeasoning, recipeStep, recipeTag, priceStore } from "../db/schema";
import { allImageKeys, candidateKeyFor, getFoodRow, imageExts, imageKeyFor, loadRecipe, loadTags, publishProblems, searchFoods } from "../services/adminRecipes";

type E = AppEnv & { Variables: { adminEmail: string } };
export const adminRecipes = new Hono<E>();
adminRecipes.use("*", requireAdmin);

const L = RECIPE_LIMITS_ADMIN;
const newId = (prefix: string) => `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
const audit = (c: { var: AppEnv["Variables"] }, action: string) => c.var.db.insert(auditLog).values({ userId: c.var.userId, action });
const bad = (c: { json: (o: unknown, s: 400) => Response }, code = "invalid") => c.json({ error: code }, 400);

// ---------- Categorias ----------

const namesSchema = z.object(Object.fromEntries(locales.map((l) => [l, z.string().trim().min(1).max(80)])) as Record<Locale, z.ZodString>);
const categoryInput = z.object({ slug: z.string().regex(/^[a-z0-9_-]{2,40}$/), names: namesSchema, position: z.number().int().min(0).max(999).optional() });

async function categoryList(c: { var: AppEnv["Variables"] }): Promise<AdminCategory[]> {
  const [cats, counts] = await Promise.all([
    c.var.db.select().from(recipeCategory).orderBy(asc(recipeCategory.position), asc(recipeCategory.slug)),
    c.var.db.select({ id: recipe.categoryId, n: count() }).from(recipe).groupBy(recipe.categoryId),
  ]);
  const n = new Map(counts.map((x) => [x.id, Number(x.n)]));
  return cats.map((k) => ({ id: k.id, slug: k.slug, names: JSON.parse(k.names), position: k.position, recipeCount: n.get(k.id) ?? 0 }));
}

adminRecipes.get("/recipe-categories", async (c) => c.json({ categories: await categoryList(c) }));

adminRecipes.post("/recipe-categories", async (c) => {
  const p = categoryInput.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return bad(c);
  const [dup] = await c.var.db.select({ id: recipeCategory.id }).from(recipeCategory).where(eq(recipeCategory.slug, p.data.slug));
  if (dup) return c.json({ error: "slug_taken" }, 409);
  const id = newId("cat");
  await c.var.db.insert(recipeCategory).values({ id, slug: p.data.slug, names: JSON.stringify(p.data.names), position: p.data.position ?? 999 });
  await audit(c, `admin.category.create:${p.data.slug}`);
  return c.json({ ok: true, id });
});

adminRecipes.put("/recipe-categories/:id", async (c) => {
  const p = categoryInput.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return bad(c);
  const id = c.req.param("id");
  const [cur] = await c.var.db.select().from(recipeCategory).where(eq(recipeCategory.id, id));
  if (!cur) return c.json({ error: "not_found" }, 404);
  if (p.data.slug !== cur.slug) {
    const [dup] = await c.var.db.select({ id: recipeCategory.id }).from(recipeCategory).where(eq(recipeCategory.slug, p.data.slug));
    if (dup) return c.json({ error: "slug_taken" }, 409);
  }
  await c.var.db.update(recipeCategory).set({ slug: p.data.slug, names: JSON.stringify(p.data.names), position: p.data.position ?? cur.position, updatedAt: new Date() }).where(eq(recipeCategory.id, id));
  await audit(c, `admin.category.update:${p.data.slug}`);
  return c.json({ ok: true });
});

adminRecipes.delete("/recipe-categories/:id", async (c) => {
  const id = c.req.param("id");
  const [cur] = await c.var.db.select().from(recipeCategory).where(eq(recipeCategory.id, id));
  if (!cur) return c.json({ error: "not_found" }, 404);
  const [{ n }] = await c.var.db.select({ n: count() }).from(recipe).where(eq(recipe.categoryId, id));
  if (Number(n) > 0) return c.json({ error: "in_use", recipes: Number(n) }, 409);
  await c.var.db.delete(recipeCategory).where(eq(recipeCategory.id, id));
  await audit(c, `admin.category.delete:${cur.slug}`);
  return c.json({ ok: true });
});

// ---------- Refeições (igual às categorias; a receita escolhe uma, ou nenhuma) ----------

async function mealList(c: { var: AppEnv["Variables"] }): Promise<AdminMeal[]> {
  const [rows, counts] = await Promise.all([
    c.var.db.select().from(recipeMeal).orderBy(asc(recipeMeal.position), asc(recipeMeal.slug)),
    c.var.db.select({ id: recipe.mealId, n: count() }).from(recipe).groupBy(recipe.mealId),
  ]);
  const n = new Map(counts.map((x) => [x.id, Number(x.n)]));
  return rows.map((k) => ({ id: k.id, slug: k.slug, names: JSON.parse(k.names), position: k.position, recipeCount: n.get(k.id) ?? 0 }));
}

adminRecipes.get("/recipe-meals", async (c) => c.json({ meals: await mealList(c) }));

adminRecipes.post("/recipe-meals", async (c) => {
  const p = categoryInput.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return bad(c);
  const [dup] = await c.var.db.select({ id: recipeMeal.id }).from(recipeMeal).where(eq(recipeMeal.slug, p.data.slug));
  if (dup) return c.json({ error: "meal_slug_taken" }, 409);
  const id = newId("meal");
  await c.var.db.insert(recipeMeal).values({ id, slug: p.data.slug, names: JSON.stringify(p.data.names), position: p.data.position ?? 999 });
  await audit(c, `admin.meal.create:${p.data.slug}`);
  return c.json({ ok: true, id });
});

adminRecipes.put("/recipe-meals/:id", async (c) => {
  const p = categoryInput.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return bad(c);
  const id = c.req.param("id");
  const [cur] = await c.var.db.select().from(recipeMeal).where(eq(recipeMeal.id, id));
  if (!cur) return c.json({ error: "not_found" }, 404);
  if (p.data.slug !== cur.slug) {
    const [dup] = await c.var.db.select({ id: recipeMeal.id }).from(recipeMeal).where(eq(recipeMeal.slug, p.data.slug));
    if (dup) return c.json({ error: "meal_slug_taken" }, 409);
  }
  await c.var.db.update(recipeMeal).set({ slug: p.data.slug, names: JSON.stringify(p.data.names), position: p.data.position ?? cur.position, updatedAt: new Date() }).where(eq(recipeMeal.id, id));
  await audit(c, `admin.meal.update:${p.data.slug}`);
  return c.json({ ok: true });
});

adminRecipes.delete("/recipe-meals/:id", async (c) => {
  const id = c.req.param("id");
  const [cur] = await c.var.db.select().from(recipeMeal).where(eq(recipeMeal.id, id));
  if (!cur) return c.json({ error: "not_found" }, 404);
  const [{ n }] = await c.var.db.select({ n: count() }).from(recipe).where(eq(recipe.mealId, id));
  if (Number(n) > 0) return c.json({ error: "meal_in_use", recipes: Number(n) }, 409);
  await c.var.db.delete(recipeMeal).where(eq(recipeMeal.id, id));
  await audit(c, `admin.meal.delete:${cur.slug}`);
  return c.json({ ok: true });
});

/** "" ou em falta = sem refeição; um id tem de existir. Devolve undefined se o id não existe. */
async function checkMeal(c: { var: AppEnv["Variables"] }, mealId: string | undefined): Promise<string | null | undefined> {
  if (!mealId) return null;
  const [m] = await c.var.db.select({ id: recipeMeal.id }).from(recipeMeal).where(eq(recipeMeal.id, mealId));
  return m ? m.id : undefined;
}

// ---------- Etiquetas ----------

const wordsSchema = z.string().max(600);
const tagInput = z.object({ names: namesSchema, words: wordsSchema.default(""), position: z.number().int().min(0).max(999).optional() });

async function tagList(c: { var: AppEnv["Variables"] }): Promise<AdminTag[]> {
  const [tags, recipes] = await Promise.all([loadTags(c.var.db), c.var.db.select({ add: recipe.tagsAdd }).from(recipe)]);
  const used = new Map<string, number>();
  for (const r of recipes) for (const k of JSON.parse(r.add || "[]") as string[]) used.set(k, (used.get(k) ?? 0) + 1);
  return tags.map((t) => ({ ...t, recipeCount: used.get(t.key) ?? 0 }));
}

adminRecipes.get("/recipe-tags", async (c) => c.json({ tags: await tagList(c) }));

adminRecipes.post("/recipe-tags", async (c) => {
  const body = (await c.req.json().catch(() => null)) as { key?: unknown } | null;
  const p = tagInput.safeParse(body);
  const key = typeof body?.key === "string" ? body.key : "";
  if (!p.success || !isTagKey(key)) return bad(c);
  const [dup] = await c.var.db.select({ key: recipeTag.key }).from(recipeTag).where(eq(recipeTag.key, key));
  if (dup) return c.json({ error: "slug_taken" }, 409);
  await c.var.db.insert(recipeTag).values({ key, names: JSON.stringify(p.data.names), words: p.data.words.trim(), builtin: false, position: p.data.position ?? 999 });
  await audit(c, `admin.tag.create:${key}`);
  return c.json({ ok: true, key });
});

adminRecipes.put("/recipe-tags/:key", async (c) => {
  const key = c.req.param("key");
  const p = tagInput.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return bad(c);
  const [cur] = await c.var.db.select().from(recipeTag).where(eq(recipeTag.key, key));
  if (!cur) return c.json({ error: "not_found" }, 404);
  await c.var.db.update(recipeTag).set({ names: JSON.stringify(p.data.names), words: p.data.words.trim(), position: p.data.position ?? cur.position, updatedAt: new Date() }).where(eq(recipeTag.key, key));
  await audit(c, `admin.tag.update:${key}`);
  return c.json({ ok: true });
});

adminRecipes.delete("/recipe-tags/:key", async (c) => {
  const key = c.req.param("key");
  const [cur] = await c.var.db.select().from(recipeTag).where(eq(recipeTag.key, key));
  if (!cur) return c.json({ error: "not_found" }, 404);
  // As de origem são calculadas pela API: não se apagam (podes mudar o nome e as palavras).
  if (cur.builtin) return c.json({ error: "builtin" }, 409);
  // Tira a etiqueta das receitas que a usavam.
  const rows = await c.var.db.select({ id: recipe.id, add: recipe.tagsAdd, remove: recipe.tagsRemove }).from(recipe);
  for (const r of rows) {
    const add = (JSON.parse(r.add || "[]") as string[]).filter((k) => k !== key);
    const remove = (JSON.parse(r.remove || "[]") as string[]).filter((k) => k !== key);
    if (add.length !== JSON.parse(r.add || "[]").length || remove.length !== JSON.parse(r.remove || "[]").length) {
      await c.var.db.update(recipe).set({ tagsAdd: JSON.stringify(add), tagsRemove: JSON.stringify(remove) }).where(eq(recipe.id, r.id));
    }
  }
  await c.var.db.delete(recipeTag).where(eq(recipeTag.key, key));
  await audit(c, `admin.tag.delete:${key}`);
  return c.json({ ok: true });
});

// ---------- Supermercados ----------

/** "https://www.Continente.pt/loja" → "continente.pt" (só o site, sem www nem caminho). */
function cleanDomain(v: string): string {
  return v.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#]/)[0] ?? "";
}
const supermarketInput = z.object({
  country: z.enum(countries),
  name: z.string().trim().min(1).max(60),
  domain: z.string().max(120).transform(cleanDomain).refine((d) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d)),
  position: z.number().int().min(0).max(999).optional(),
});

adminRecipes.get("/supermarkets", async (c) => {
  const country = c.req.query("country");
  const where = country && (countries as readonly string[]).includes(country) ? eq(priceStore.country, country) : undefined;
  const rows = await c.var.db.select().from(priceStore).where(where).orderBy(asc(priceStore.country), asc(priceStore.position), asc(priceStore.name));
  const out: AdminSupermarket[] = rows.map((x) => ({ id: x.id, country: x.country as Country, name: x.name, domain: x.domain, position: x.position }));
  return c.json({ supermarkets: out });
});

adminRecipes.post("/supermarkets", async (c) => {
  const p = supermarketInput.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return bad(c);
  const [dup] = await c.var.db.select({ id: priceStore.id }).from(priceStore).where(and(eq(priceStore.country, p.data.country), eq(priceStore.domain, p.data.domain)));
  if (dup) return c.json({ error: "store_taken" }, 409);
  const id = newId("sup");
  await c.var.db.insert(priceStore).values({ id, ...p.data, position: p.data.position ?? 999 });
  await audit(c, `admin.supermarket.create:${p.data.country}:${p.data.domain}`);
  return c.json({ ok: true, id });
});

adminRecipes.put("/supermarkets/:id", async (c) => {
  const id = c.req.param("id");
  const p = supermarketInput.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return bad(c);
  const [cur] = await c.var.db.select().from(priceStore).where(eq(priceStore.id, id));
  if (!cur) return c.json({ error: "not_found" }, 404);
  const [dup] = await c.var.db.select({ id: priceStore.id }).from(priceStore).where(and(eq(priceStore.country, p.data.country), eq(priceStore.domain, p.data.domain)));
  if (dup && dup.id !== id) return c.json({ error: "store_taken" }, 409);
  await c.var.db.update(priceStore).set({ ...p.data, position: p.data.position ?? cur.position, updatedAt: new Date() }).where(eq(priceStore.id, id));
  await audit(c, `admin.supermarket.update:${id}`);
  return c.json({ ok: true });
});

adminRecipes.delete("/supermarkets/:id", async (c) => {
  const id = c.req.param("id");
  const res = await c.var.db.delete(priceStore).where(eq(priceStore.id, id)).returning({ id: priceStore.id });
  if (res.length === 0) return c.json({ error: "not_found" }, 404);
  await audit(c, `admin.supermarket.delete:${id}`);
  return c.json({ ok: true });
});

// ---------- Alimentos do país ----------

adminRecipes.get("/foods", async (c) => {
  const country = c.req.query("country") ?? "";
  if (!(countries as readonly string[]).includes(country)) return bad(c, "country");
  const q = (c.req.query("q") ?? "").trim();
  if (q.length < 1) return c.json({ source: recipeFoodTable(country as Country), foods: [] });
  return c.json({ source: recipeFoodTable(country as Country), foods: await searchFoods(c.var.db, country as Country, q) });
});

// ---------- Receitas ----------

adminRecipes.get("/recipes", async (c) => {
  const country = c.req.query("country");
  const category = c.req.query("category");
  const meal = c.req.query("meal");
  const status = c.req.query("status");
  const q = (c.req.query("q") ?? "").trim();
  const where = and(
    country && (countries as readonly string[]).includes(country) ? eq(recipe.country, country) : undefined,
    category ? eq(recipe.categoryId, category) : undefined,
    meal ? eq(recipe.mealId, meal) : undefined,
    status && (recipeStatuses as readonly string[]).includes(status) ? eq(recipe.status, status) : undefined,
    q ? ilike(recipe.title, `%${q.replace(/[%_]/g, "")}%`) : undefined,
  );
  const rows = await c.var.db.select().from(recipe).where(where).orderBy(sql`${recipe.updatedAt} desc`).limit(300);
  const items: AdminRecipeListItem[] = await Promise.all(
    rows.map(async (r) => ({
      id: r.id,
      country: r.country as Country,
      categoryId: r.categoryId,
      mealId: r.mealId ?? "",
      title: r.title,
      status: r.status as RecipeStatus,
      servings: r.servings,
      difficulty: r.difficulty as DifficultyLevel,
      hasImage: r.imageKey ? await c.var.photos.exists(r.imageKey) : false,
      updatedAt: r.updatedAt.toISOString(),
    })),
  );
  return c.json({ recipes: items });
});

const createInput = z.object({
  country: z.enum(countries),
  categoryId: z.string().min(1),
  mealId: z.string().max(60).optional(),
  title: z.string().trim().min(1).max(L.titleMax),
  servings: z.number().int().min(1).max(L.servingsMax),
});

adminRecipes.post("/recipes", async (c) => {
  const p = createInput.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return bad(c);
  const [cat] = await c.var.db.select({ id: recipeCategory.id }).from(recipeCategory).where(eq(recipeCategory.id, p.data.categoryId));
  if (!cat) return bad(c, "category");
  const mealId = await checkMeal(c, p.data.mealId);
  if (mealId === undefined) return bad(c, "meal");
  const id = newId("rec");
  await c.var.db.insert(recipe).values({ id, ...p.data, mealId });
  await audit(c, `admin.recipe.create:${id}`);
  return c.json({ ok: true, id });
});

adminRecipes.get("/recipes/:id", async (c) => {
  const r = await loadRecipe(c.var.db, c.var.photos, c.req.param("id"));
  return r ? c.json(r) : c.json({ error: "not_found" }, 404);
});

const tagArray = z.array(z.string().max(40)).max(60).transform((a) => [...new Set(a.filter(isTagKey))]);
const updateInput = z.object({
  country: z.enum(countries).optional(),
  categoryId: z.string().min(1).optional(),
  mealId: z.string().max(60).optional(),
  title: z.string().trim().min(1).max(L.titleMax).optional(),
  description: z.string().trim().max(L.descriptionMax).optional(),
  servings: z.number().int().min(1).max(L.servingsMax).optional(),
  difficulty: z.number().int().refine((v) => (difficultyLevels as readonly number[]).includes(v)).optional(),
  prepMin: z.number().int().min(0).max(L.minutesMax).optional(),
  cookMin: z.number().int().min(0).max(L.minutesMax).optional(),
  status: z.enum(recipeStatuses).optional(),
  imagePrompt: z.string().max(L.promptMax).optional(),
  tagsAdd: tagArray.optional(),
  tagsRemove: tagArray.optional(),
});

adminRecipes.put("/recipes/:id", async (c) => {
  const id = c.req.param("id");
  const p = updateInput.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return bad(c);
  const [cur] = await c.var.db.select().from(recipe).where(eq(recipe.id, id));
  if (!cur) return c.json({ error: "not_found" }, 404);
  const d = p.data;
  if (d.country && d.country !== cur.country) {
    const [{ n }] = await c.var.db.select({ n: count() }).from(recipeIngredient).where(eq(recipeIngredient.recipeId, id));
    // Os ingredientes são da tabela do país: trocar de país com ingredientes dava um prato com alimentos que lá não existem.
    if (Number(n) > 0) return c.json({ error: "country_locked" }, 409);
  }
  if (d.categoryId) {
    const [cat] = await c.var.db.select({ id: recipeCategory.id }).from(recipeCategory).where(eq(recipeCategory.id, d.categoryId));
    if (!cat) return bad(c, "category");
  }
  if (d.status === "published") {
    const r = await loadRecipe(c.var.db, c.var.photos, id);
    const problems = r ? publishProblems({ ...r, title: d.title ?? r.title, prepMin: d.prepMin ?? r.prepMin, cookMin: d.cookMin ?? r.cookMin }) : ["missing"];
    if (problems.length) return c.json({ error: "incomplete", problems }, 422);
  }
  const { tagsAdd, tagsRemove, mealId: mealInput, ...rest } = d;
  let mealPatch: { mealId: string | null } | Record<string, never> = {};
  if (mealInput !== undefined) {
    const mealId = await checkMeal(c, mealInput);
    if (mealId === undefined) return bad(c, "meal");
    mealPatch = { mealId };
  }
  await c.var.db
    .update(recipe)
    .set({ ...rest, ...mealPatch, ...(tagsAdd ? { tagsAdd: JSON.stringify(tagsAdd) } : {}), ...(tagsRemove ? { tagsRemove: JSON.stringify(tagsRemove) } : {}), updatedAt: new Date() })
    .where(eq(recipe.id, id));
  await audit(c, `admin.recipe.update:${id}`);
  return c.json({ ok: true });
});

adminRecipes.delete("/recipes/:id", async (c) => {
  const id = c.req.param("id");
  const [cur] = await c.var.db.select({ id: recipe.id }).from(recipe).where(eq(recipe.id, id));
  if (!cur) return c.json({ error: "not_found" }, 404);
  await c.var.photos.delete([...allImageKeys(id), candidateKeyFor(id)]);
  await c.var.db.delete(recipe).where(eq(recipe.id, id));
  await audit(c, `admin.recipe.delete:${id}`);
  return c.json({ ok: true });
});

async function touch(c: { var: AppEnv["Variables"] }, id: string) {
  await c.var.db.update(recipe).set({ updatedAt: new Date() }).where(eq(recipe.id, id));
}

// ---------- Ingredientes ----------

const qtySchema = z.number().positive().max(L.gramsMax);
const unitSchema = z.enum(ingredientUnits);
const labelSchema = z.string().trim().max(120);
const ingredientInput = z.object({
  source: z.string().optional(),
  code: z.string().min(1).max(40),
  qty: qtySchema,
  unit: unitSchema.default("g"),
  unitGrams: z.number().positive().max(L.gramsMax).optional(),
  label: labelSchema.optional(),
  note: z.string().trim().max(120).optional(),
});

adminRecipes.post("/recipes/:id/ingredients", async (c) => {
  const id = c.req.param("id");
  const p = ingredientInput.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return bad(c);
  const [r] = await c.var.db.select().from(recipe).where(eq(recipe.id, id));
  if (!r) return c.json({ error: "not_found" }, 404);
  const table = recipeFoodTable(r.country as Country);
  // Mesmo que o painel enviasse outra tabela, a API só aceita a do país da receita.
  if (p.data.source && p.data.source !== table) return c.json({ error: "wrong_table", expected: table }, 422);
  const food = await getFoodRow(c.var.db, table, p.data.code);
  if (!food) return c.json({ error: "food_not_in_country" }, 422);
  const [{ n }] = await c.var.db.select({ n: count() }).from(recipeIngredient).where(eq(recipeIngredient.recipeId, id));
  if (Number(n) >= L.ingredientsMax) return c.json({ error: "too_many" }, 422);
  const [{ max }] = await c.var.db.select({ max: sql<number>`coalesce(max(${recipeIngredient.position}), -1)` }).from(recipeIngredient).where(eq(recipeIngredient.recipeId, id));
  // Em "un", dente ou folha (ex.: 2 ovos) é preciso saber quanto pesa 1 unidade.
  const unitGrams = isCountUnit(p.data.unit) ? (p.data.unitGrams ?? 0) : 0;
  if (isCountUnit(p.data.unit) && !(unitGrams > 0)) return bad(c);
  const grams = toGrams(p.data.qty, p.data.unit, densityOf(food.name, food.subject), unitGrams);
  if (grams > L.gramsMax || grams <= 0) return bad(c);
  const ingId = newId("ing");
  const label = p.data.label && p.data.label !== food.name ? p.data.label : "";
  await c.var.db.insert(recipeIngredient).values({ id: ingId, recipeId: id, position: Number(max) + 1, foodSource: table, foodCode: p.data.code, grams, qty: p.data.qty, unit: p.data.unit, unitGrams, label, note: p.data.note ?? "" });
  await touch(c, id);
  return c.json({ ok: true, id: ingId, grams });
});

const ingredientPatch = z.object({ qty: qtySchema.optional(), unit: unitSchema.optional(), unitGrams: z.number().positive().max(L.gramsMax).optional(), label: labelSchema.optional(), note: z.string().trim().max(120).optional() });

adminRecipes.put("/recipes/:id/ingredients/:ingId", async (c) => {
  const { id, ingId } = c.req.param();
  const p = ingredientPatch.safeParse(await c.req.json().catch(() => null));
  if (!p.success || Object.keys(p.data).length === 0) return bad(c);
  const [cur] = await c.var.db.select().from(recipeIngredient).where(and(eq(recipeIngredient.id, ingId), eq(recipeIngredient.recipeId, id)));
  if (!cur) return c.json({ error: "not_found" }, 404);
  const food = await getFoodRow(c.var.db, cur.foodSource as FoodTableSource, cur.foodCode);
  const qty = p.data.qty ?? cur.qty;
  const unit = p.data.unit ?? (isIngredientUnit(cur.unit) ? cur.unit : "g");
  const unitGrams = isCountUnit(unit) ? (p.data.unitGrams ?? cur.unitGrams) : 0;
  if (isCountUnit(unit) && !(unitGrams > 0)) return bad(c);
  const grams = toGrams(qty, unit, densityOf(food?.name ?? "", food?.subject ?? "other"), unitGrams);
  if (grams > L.gramsMax || grams <= 0) return bad(c);
  // Nome igual ao da tabela = sem texto à mão.
  const label = p.data.label === undefined ? undefined : p.data.label === food?.name ? "" : p.data.label;
  await c.var.db
    .update(recipeIngredient)
    .set({ qty, unit, unitGrams, grams, ...(label !== undefined ? { label } : {}), ...(p.data.note !== undefined ? { note: p.data.note } : {}) })
    .where(eq(recipeIngredient.id, ingId));
  await touch(c, id);
  return c.json({ ok: true, grams });
});

adminRecipes.delete("/recipes/:id/ingredients/:ingId", async (c) => {
  const { id, ingId } = c.req.param();
  const res = await c.var.db.delete(recipeIngredient).where(and(eq(recipeIngredient.id, ingId), eq(recipeIngredient.recipeId, id))).returning({ id: recipeIngredient.id });
  if (res.length === 0) return c.json({ error: "not_found" }, 404);
  await touch(c, id);
  return c.json({ ok: true });
});

// ---------- Temperos ----------

const seasoningInput = z.object({
  name: z.string().trim().min(1).max(L.seasoningNameMax),
  qty: z.number().min(0).max(L.gramsMax).default(0),
  unit: unitSchema.default("qb"),
});
const seasoningPatch = seasoningInput.partial();

adminRecipes.post("/recipes/:id/seasonings", async (c) => {
  const id = c.req.param("id");
  const p = seasoningInput.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return bad(c);
  // Com medida que não seja q.b. é preciso uma quantidade.
  if (p.data.unit !== "qb" && !(p.data.qty > 0)) return bad(c);
  const [r] = await c.var.db.select({ id: recipe.id }).from(recipe).where(eq(recipe.id, id));
  if (!r) return c.json({ error: "not_found" }, 404);
  const [{ n }] = await c.var.db.select({ n: count() }).from(recipeSeasoning).where(eq(recipeSeasoning.recipeId, id));
  if (Number(n) >= L.seasoningsMax) return c.json({ error: "too_many" }, 422);
  const [{ max }] = await c.var.db.select({ max: sql<number>`coalesce(max(${recipeSeasoning.position}), -1)` }).from(recipeSeasoning).where(eq(recipeSeasoning.recipeId, id));
  const sid = newId("sea");
  await c.var.db.insert(recipeSeasoning).values({ id: sid, recipeId: id, position: Number(max) + 1, name: p.data.name, qty: p.data.unit === "qb" ? 0 : p.data.qty, unit: p.data.unit });
  await touch(c, id);
  return c.json({ ok: true, id: sid });
});

adminRecipes.put("/recipes/:id/seasonings/:sid", async (c) => {
  const { id, sid } = c.req.param();
  const p = seasoningPatch.safeParse(await c.req.json().catch(() => null));
  if (!p.success || Object.keys(p.data).length === 0) return bad(c);
  const [cur] = await c.var.db.select().from(recipeSeasoning).where(and(eq(recipeSeasoning.id, sid), eq(recipeSeasoning.recipeId, id)));
  if (!cur) return c.json({ error: "not_found" }, 404);
  const unit = p.data.unit ?? cur.unit;
  const qty = unit === "qb" ? 0 : (p.data.qty ?? cur.qty);
  if (unit !== "qb" && !(qty > 0)) return bad(c);
  await c.var.db.update(recipeSeasoning).set({ name: p.data.name ?? cur.name, qty, unit }).where(eq(recipeSeasoning.id, sid));
  await touch(c, id);
  return c.json({ ok: true });
});

adminRecipes.delete("/recipes/:id/seasonings/:sid", async (c) => {
  const { id, sid } = c.req.param();
  const res = await c.var.db.delete(recipeSeasoning).where(and(eq(recipeSeasoning.id, sid), eq(recipeSeasoning.recipeId, id))).returning({ id: recipeSeasoning.id });
  if (res.length === 0) return c.json({ error: "not_found" }, 404);
  await touch(c, id);
  return c.json({ ok: true });
});

// ---------- Passos, benefícios e substituições (3 listas iguais, separadas por "kind") ----------

const stepInput = z.object({ text: z.string().trim().min(1).max(L.stepMax), kind: z.enum(recipeListKinds).default("step") });
const kindOf = (k: unknown): RecipeListKind => (recipeListKinds as readonly string[]).includes(k as string) ? (k as RecipeListKind) : "step";

adminRecipes.post("/recipes/:id/steps", async (c) => {
  const id = c.req.param("id");
  const p = stepInput.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return bad(c);
  const [r] = await c.var.db.select({ id: recipe.id }).from(recipe).where(eq(recipe.id, id));
  if (!r) return c.json({ error: "not_found" }, 404);
  const same = and(eq(recipeStep.recipeId, id), eq(recipeStep.kind, p.data.kind));
  const [{ n, max }] = await c.var.db.select({ n: count(), max: sql<number>`coalesce(max(${recipeStep.position}), -1)` }).from(recipeStep).where(same);
  if (Number(n) >= L.stepsMax) return c.json({ error: "too_many" }, 422);
  const stepId = newId("stp");
  await c.var.db.insert(recipeStep).values({ id: stepId, recipeId: id, kind: p.data.kind, position: Number(max) + 1, text: p.data.text });
  await touch(c, id);
  return c.json({ ok: true, id: stepId });
});

adminRecipes.put("/recipes/:id/steps-order", async (c) => {
  const id = c.req.param("id");
  const p = z.object({ ids: z.array(z.string()).max(L.stepsMax), kind: z.enum(recipeListKinds).default("step") }).safeParse(await c.req.json().catch(() => null));
  if (!p.success) return bad(c);
  const current = await c.var.db.select({ id: recipeStep.id }).from(recipeStep).where(and(eq(recipeStep.recipeId, id), eq(recipeStep.kind, p.data.kind)));
  const same = current.length === p.data.ids.length && new Set(p.data.ids).size === p.data.ids.length && current.every((s) => p.data.ids.includes(s.id));
  if (!same) return bad(c, "order");
  for (const [i, stepId] of p.data.ids.entries()) await c.var.db.update(recipeStep).set({ position: i }).where(and(eq(recipeStep.id, stepId), eq(recipeStep.recipeId, id)));
  await touch(c, id);
  return c.json({ ok: true });
});

adminRecipes.put("/recipes/:id/steps/:stepId", async (c) => {
  const { id, stepId } = c.req.param();
  const p = stepInput.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return bad(c);
  const res = await c.var.db.update(recipeStep).set({ text: p.data.text }).where(and(eq(recipeStep.id, stepId), eq(recipeStep.recipeId, id))).returning({ id: recipeStep.id });
  if (res.length === 0) return c.json({ error: "not_found" }, 404);
  await touch(c, id);
  return c.json({ ok: true });
});

adminRecipes.delete("/recipes/:id/steps/:stepId", async (c) => {
  const { id, stepId } = c.req.param();
  const res = await c.var.db.delete(recipeStep).where(and(eq(recipeStep.id, stepId), eq(recipeStep.recipeId, id))).returning({ id: recipeStep.id, kind: recipeStep.kind });
  if (res.length === 0) return c.json({ error: "not_found" }, 404);
  // Fecha o buraco na ordem (0,1,2...) só dentro da mesma lista.
  const rest = await c.var.db.select({ id: recipeStep.id }).from(recipeStep).where(and(eq(recipeStep.recipeId, id), eq(recipeStep.kind, kindOf(res[0]!.kind)))).orderBy(asc(recipeStep.position));
  for (const [i, s] of rest.entries()) await c.var.db.update(recipeStep).set({ position: i }).where(eq(recipeStep.id, s.id));
  await touch(c, id);
  return c.json({ ok: true });
});

// ---------- Foto ----------

const IMAGE_MAX = 5 * 1024 * 1024;
function looksLike(bytes: Uint8Array, type: string): boolean {
  const at = (i: number, s: string) => [...s].every((ch, j) => bytes[i + j] === ch.charCodeAt(0));
  if (type === "image/png") return bytes[0] === 0x89 && at(1, "PNG");
  if (type === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "image/webp") return at(0, "RIFF") && at(8, "WEBP");
  return false;
}

/** Guarda a imagem como a oficial e tira as outras versões (senão ficava uma antiga com outra extensão). */
async function setImage(c: { var: AppEnv["Variables"] }, id: string, bytes: Uint8Array, type: string) {
  const ext = imageExts[type]!;
  const key = imageKeyFor(id, ext);
  await c.var.photos.delete(allImageKeys(id).filter((k) => k !== key));
  await c.var.photos.put(key, bytes, type);
  await c.var.db.update(recipe).set({ imageKey: key, updatedAt: new Date() }).where(eq(recipe.id, id));
  return key;
}

adminRecipes.put("/recipes/:id/image", async (c) => {
  const id = c.req.param("id");
  const [r] = await c.var.db.select({ id: recipe.id }).from(recipe).where(eq(recipe.id, id));
  if (!r) return c.json({ error: "not_found" }, 404);
  const type = (c.req.header("Content-Type") ?? "").split(";")[0]!.trim().toLowerCase();
  if (!imageExts[type]) return c.json({ error: "unsupported_type" }, 415);
  if (Number(c.req.header("Content-Length") ?? "0") > IMAGE_MAX) return c.json({ error: "too_large" }, 413);
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (bytes.length === 0) return c.json({ error: "empty" }, 400);
  if (bytes.length > IMAGE_MAX) return c.json({ error: "too_large" }, 413);
  if (!looksLike(bytes, type)) return c.json({ error: "unsupported_type" }, 415);
  const key = await setImage(c, id, bytes, type);
  await audit(c, `admin.recipe.image.put:${key}`);
  return c.json({ ok: true, key });
});

adminRecipes.delete("/recipes/:id/image", async (c) => {
  const id = c.req.param("id");
  await c.var.photos.delete(allImageKeys(id));
  await c.var.db.update(recipe).set({ imageKey: null, updatedAt: new Date() }).where(eq(recipe.id, id));
  await audit(c, `admin.recipe.image.delete:${id}`);
  return c.json({ ok: true });
});

adminRecipes.get("/recipes/:id/image", async (c) => {
  const id = c.req.param("id");
  let key: string | null = candidateKeyFor(id);
  if (c.req.query("candidate") !== "1") {
    const [r] = await c.var.db.select({ imageKey: recipe.imageKey }).from(recipe).where(eq(recipe.id, id));
    key = r?.imageKey ?? null;
  }
  const file = key ? await c.var.photos.get(key) : null;
  if (!file) return c.json({ error: "not_found" }, 404);
  // O painel (outro endereço) mostra a imagem com <img>.
  return new Response(file.body as BodyInit, { headers: { "Content-Type": file.type, "Cache-Control": "no-store", "Cross-Origin-Resource-Policy": "cross-origin" } });
});

/** Causa técnica da falha da IA para o admin (sem chaves): ex. "OpenAI imagens 403: organização por verificar". */
const aiDetail = (err: unknown) => (err instanceof Error ? err.message : String(err)).replace(/sk-[\w*-]+/g, "[chave]").slice(0, 300);

adminRecipes.post("/recipes/:id/image/generate", async (c) => {
  const id = c.req.param("id");
  if (!c.var.imageGen) return c.json({ error: "ai_unavailable" }, 503);
  const body = z.object({ prompt: z.string().max(L.promptMax).optional() }).safeParse(await c.req.json().catch(() => ({})));
  if (!body.success) return bad(c);
  if (body.data.prompt !== undefined) await c.var.db.update(recipe).set({ imagePrompt: body.data.prompt }).where(eq(recipe.id, id));
  const r = await loadRecipe(c.var.db, c.var.photos, id);
  if (!r) return c.json({ error: "not_found" }, 404);
  if (r.ingredients.length === 0) return c.json({ error: "no_ingredients" }, 422);
  try {
    const img = await c.var.imageGen.generate(r.imageBrief);
    await c.var.photos.put(candidateKeyFor(id), img.bytes, img.type);
  } catch (err) {
    console.error("recipe image", err);
    return c.json({ error: "ai_failed", detail: aiDetail(err) }, 502);
  }
  await audit(c, `admin.recipe.image.generate:${id}`);
  return c.json({ ok: true, model: c.var.imageGen.model });
});

adminRecipes.post("/recipes/:id/image/accept", async (c) => {
  const id = c.req.param("id");
  const file = await c.var.photos.get(candidateKeyFor(id));
  if (!file) return c.json({ error: "no_candidate" }, 404);
  const bytes = file.body instanceof Uint8Array ? file.body : new Uint8Array(await new Response(file.body).arrayBuffer());
  const key = await setImage(c, id, bytes, file.type);
  await c.var.photos.delete([candidateKeyFor(id)]);
  await audit(c, `admin.recipe.image.accept:${key}`);
  return c.json({ ok: true, key });
});

adminRecipes.delete("/recipes/:id/image/candidate", async (c) => {
  await c.var.photos.delete([candidateKeyFor(c.req.param("id"))]);
  return c.json({ ok: true });
});

// ---------- Custo ----------

adminRecipes.post("/recipes/:id/cost", async (c) => {
  const id = c.req.param("id");
  if (!c.var.costEstimator) return c.json({ error: "ai_unavailable" }, 503);
  const body = z.object({ supermarketId: z.string().min(1).optional() }).safeParse(await c.req.json().catch(() => ({})));
  if (!body.success) return bad(c);
  const r = await loadRecipe(c.var.db, c.var.photos, id);
  if (!r) return c.json({ error: "not_found" }, 404);
  if (r.ingredients.length === 0) return c.json({ error: "no_ingredients" }, 422);
  // Supermercado escolhido: tem de ser do país da receita; a IA só procura no site dele.
  let store: { name: string; domain: string } | undefined;
  if (body.data.supermarketId) {
    const [s] = await c.var.db.select().from(priceStore).where(and(eq(priceStore.id, body.data.supermarketId), eq(priceStore.country, r.country)));
    if (!s) return bad(c, "supermarket");
    store = { name: s.name, domain: s.domain };
  }
  try {
    const est = await c.var.costEstimator.estimate({ country: r.country, title: r.title, servings: r.servings, ingredients: r.ingredients.map((i) => ({ name: i.name, grams: i.grams })), ...(store ? { supermarket: store } : {}) });
    await c.var.db
      .update(recipe)
      .set({ costMinMinor: est.minMinor, costMaxMinor: est.maxMinor, costCurrency: est.currency, costSources: JSON.stringify(est.sources), costNote: est.note, costSupermarket: est.supermarket ?? null, costCheckedAt: new Date(), updatedAt: new Date() })
      .where(eq(recipe.id, id));
  } catch (err) {
    // O supermercado não mostra preços: o painel pergunta se quer procurar noutro.
    if (err instanceof PriceNotFound) return c.json({ error: "price_not_found", supermarket: err.supermarket }, 422);
    console.error("recipe cost", err);
    return c.json({ error: "ai_failed", detail: aiDetail(err) }, 502);
  }
  await audit(c, `admin.recipe.cost:${id}`);
  return c.json({ ok: true });
});

adminRecipes.delete("/recipes/:id/cost", async (c) => {
  const id = c.req.param("id");
  await c.var.db.update(recipe).set({ costMinMinor: null, costMaxMinor: null, costCurrency: null, costSources: null, costNote: null, costSupermarket: null, costCheckedAt: null }).where(eq(recipe.id, id));
  return c.json({ ok: true });
});

/** Corrigir ou tirar UMA fonte de preço (ex.: a ligação do supermercado aponta para outro produto). */
const sourcePatch = z.object({ url: z.string().url().max(500).refine((u) => u.startsWith("https://")).optional(), store: z.string().trim().min(1).max(80).optional() });
async function costSourcesOf(c: { var: AppEnv["Variables"] }, id: string) {
  const [r] = await c.var.db.select({ s: recipe.costSources }).from(recipe).where(eq(recipe.id, id));
  return r?.s ? (JSON.parse(r.s) as CostSource[]) : null;
}

adminRecipes.put("/recipes/:id/cost/sources/:index", async (c) => {
  const id = c.req.param("id");
  const i = Number(c.req.param("index"));
  const p = sourcePatch.safeParse(await c.req.json().catch(() => null));
  if (!p.success || Object.keys(p.data).length === 0) return bad(c);
  const list = await costSourcesOf(c, id);
  if (!list || !Number.isInteger(i) || !list[i]) return c.json({ error: "not_found" }, 404);
  list[i] = { ...list[i]!, ...p.data };
  await c.var.db.update(recipe).set({ costSources: JSON.stringify(list), updatedAt: new Date() }).where(eq(recipe.id, id));
  await audit(c, `admin.recipe.cost.source.edit:${id}:${i}`);
  return c.json({ ok: true });
});

/**
 * Mudar o supermercado de UM ingrediente: a IA procura só esse ingrediente na loja escolhida e o total do prato
 * passa a ser a soma das linhas. Só funciona com custos que já têm valor por linha.
 */
adminRecipes.post("/recipes/:id/cost/sources/:index/reprice", async (c) => {
  const id = c.req.param("id");
  const i = Number(c.req.param("index"));
  if (!c.var.costEstimator) return c.json({ error: "ai_unavailable" }, 503);
  const body = z.object({ supermarketId: z.string().min(1) }).safeParse(await c.req.json().catch(() => null));
  if (!body.success) return bad(c);
  const r = await loadRecipe(c.var.db, c.var.photos, id);
  if (!r || !r.cost) return c.json({ error: "not_found" }, 404);
  const list = await costSourcesOf(c, id);
  if (!list || !Number.isInteger(i) || !list[i]) return c.json({ error: "not_found" }, 404);
  if (!costTotals(list)) return c.json({ error: "recalc_needed" }, 409);
  const line = list[i]!;
  const matched = matchCostLines(r.ingredients, list)[i];
  const grams = line.grams ?? (matched != null ? r.ingredients[matched]?.grams : undefined);
  if (!grams) return c.json({ error: "no_grams" }, 422);
  const [s] = await c.var.db.select().from(priceStore).where(and(eq(priceStore.id, body.data.supermarketId), eq(priceStore.country, r.country)));
  if (!s) return bad(c, "supermarket");
  const before = { minMinor: r.cost.minMinor, maxMinor: r.cost.maxMinor };
  try {
    list[i] = await c.var.costEstimator.priceItem({ country: r.country, item: { name: line.ingredient ?? (matched != null ? r.ingredients[matched]!.name : line.item), grams }, supermarket: { name: s.name, domain: s.domain } });
  } catch (err) {
    if (err instanceof PriceNotFound) return c.json({ error: "price_not_found", supermarket: err.supermarket }, 422);
    console.error("recipe item price", err);
    return c.json({ error: "ai_failed", detail: aiDetail(err) }, 502);
  }
  const after = costTotals(list)!;
  const stores = [...new Set(list.map((x) => x.store))];
  await c.var.db
    .update(recipe)
    .set({ costSources: JSON.stringify(list), costMinMinor: after.minMinor, costMaxMinor: after.maxMinor, costSupermarket: stores.length === 1 ? stores[0]! : null, updatedAt: new Date() })
    .where(eq(recipe.id, id));
  await audit(c, `admin.recipe.cost.reprice:${id}:${i}:${s.domain}`);
  return c.json({ ok: true, before, after });
});

adminRecipes.delete("/recipes/:id/cost/sources/:index", async (c) => {
  const id = c.req.param("id");
  const i = Number(c.req.param("index"));
  const list = await costSourcesOf(c, id);
  if (!list || !Number.isInteger(i) || !list[i]) return c.json({ error: "not_found" }, 404);
  list.splice(i, 1);
  // Com valores por linha, tirar uma fonte também tira o seu custo do total.
  const totals = costTotals(list);
  await c.var.db
    .update(recipe)
    .set({ costSources: JSON.stringify(list), ...(totals ? { costMinMinor: totals.minMinor, costMaxMinor: totals.maxMinor } : {}), updatedAt: new Date() })
    .where(eq(recipe.id, id));
  await audit(c, `admin.recipe.cost.source.remove:${id}:${i}`);
  return c.json({ ok: true });
});

