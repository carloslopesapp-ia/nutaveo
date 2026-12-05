/**
 * Painel admin: receitas na base de dados (por país, só com ingredientes da tabela desse país).
 * Lê tudo o que o painel precisa numa só chamada: dados, ingredientes, passos, nutrientes, etiquetas e custo.
 */
import { and, asc, eq, inArray, or, sql } from "drizzle-orm";
import {
  computeNutrition,
  finalTags,
  foodNutrients,
  imageBrief,
  isCountry,
  isIngredientUnit,
  plainFoodText,
  recipeFoodTable,
  tagsFromFoods,
  type AdminFoodHit,
  type AdminRecipe,
  type AdminRecipeIngredient,
  type Country,
  type MarketLocale,
  type DifficultyLevel,
  type FoodTableSource,
  type IngredientUnit,
  type RecipeStatus,
  type RecipeTag,
} from "@nutaveo/domain";
import type { Db } from "../db/client";
import { schema } from "../db/client";
import type { PhotoStore } from "../storage/photos";

const { recipe, recipeIngredient, recipeSeasoning, recipeStep, recipeTag, foodComposition } = schema;

export const imageExts: Record<string, string> = { "image/png": "png", "image/webp": "webp", "image/jpeg": "jpg" };
export const imageKeyFor = (id: string, ext: string) => `recipe-db/${id}.${ext}`;
export const candidateKeyFor = (id: string) => `recipe-db/${id}.candidate.png`;
export const allImageKeys = (id: string) => Object.values(imageExts).map((e) => imageKeyFor(id, e));

const parseJson = <T>(s: string | null | undefined, fallback: T): T => {
  try {
    return s ? (JSON.parse(s) as T) : fallback;
  } catch {
    return fallback;
  }
};
const tagList = (s: string, known: Set<string>): RecipeTag[] => parseJson<string[]>(s, []).filter((k) => known.has(k));

/** Etiquetas do painel por ordem (as de origem primeiro, depois as criadas). */
export async function loadTags(db: Db) {
  const rows = await db.select().from(recipeTag).orderBy(asc(recipeTag.position), asc(recipeTag.key));
  return rows.map((t) => ({ key: t.key, names: parseJson<Record<MarketLocale, string>>(t.names, {} as Record<MarketLocale, string>), words: t.words, builtin: t.builtin, position: t.position }));
}

/** "lulas" também encontra "lula" e "potatoes" também "potatoe": tira o s ou o es do fim (plural simples). */
export function wordForms(w: string): string[] {
  const forms = [w];
  if (w.length > 3 && w.endsWith("s")) forms.push(w.slice(0, -1));
  if (w.length > 4 && w.endsWith("es")) forms.push(w.slice(0, -2));
  return forms;
}

/** Pesquisa na tabela do país (e só nela). Palavras soltas, sem acentos nem maiúsculas. */
export async function searchFoods(db: Db, country: Country, query: string, limit = 30): Promise<AdminFoodHit[]> {
  const source = recipeFoodTable(country);
  const words = plainFoodText(query).split(" ").filter(Boolean).slice(0, 5);
  const plain = sql`translate(lower(${foodComposition.name}), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn')`;
  const rows = await db
    .select({ source: foodComposition.source, code: foodComposition.code, name: foodComposition.name, subject: foodComposition.subject, per100g: foodComposition.per100g })
    .from(foodComposition)
    .where(and(eq(foodComposition.source, source), ...words.map((w) => or(...wordForms(w).map((f) => sql`${plain} like ${"%" + f + "%"}`))!)))
    // Primeiro os que começam pela 1.ª palavra ("arroz, cozido" antes de "pudim de arroz"), depois os de nome mais curto.
    .orderBy(sql`case when ${plain} like ${(words[0] ?? "") + "%"} then 0 else 1 end`, sql`length(${foodComposition.name})`, asc(foodComposition.name))
    .limit(limit);
  return rows.map((r) => ({
    source: r.source as FoodTableSource,
    code: r.code,
    name: r.name,
    subject: r.subject,
    energyKcal: parseJson<{ energyKcal?: number | null }>(r.per100g, {}).energyKcal ?? null,
  }));
}

export async function getFoodRow(db: Db, source: FoodTableSource, code: string) {
  const [f] = await db.select({ name: foodComposition.name, subject: foodComposition.subject }).from(foodComposition).where(and(eq(foodComposition.source, source), eq(foodComposition.code, code)));
  return f ?? null;
}

/** A receita completa, como o painel a mostra. null se não existir. */
export async function loadRecipe(db: Db, photos: PhotoStore, id: string): Promise<AdminRecipe | null> {
  const [r] = await db.select().from(recipe).where(eq(recipe.id, id));
  if (!r) return null;
  const country = r.country as Country;
  const [lines, seasoningRows, listRows] = await Promise.all([
    db.select().from(recipeIngredient).where(eq(recipeIngredient.recipeId, id)).orderBy(asc(recipeIngredient.position)),
    db.select().from(recipeSeasoning).where(eq(recipeSeasoning.recipeId, id)).orderBy(asc(recipeSeasoning.position)),
    db.select().from(recipeStep).where(eq(recipeStep.recipeId, id)).orderBy(asc(recipeStep.position)),
  ]);
  const listOf = (kind: string) => listRows.filter((s) => s.kind === kind).map((s) => ({ id: s.id, position: s.position, text: s.text }));
  const steps = listOf("step");
  const codes = [...new Set(lines.map((l) => l.foodCode))];
  const foods = codes.length
    ? await db.select().from(foodComposition).where(and(eq(foodComposition.source, recipeFoodTable(country)), inArray(foodComposition.code, codes)))
    : [];
  const byCode = new Map(foods.map((f) => [f.code, f]));
  const nutrientsOf = (code: string) => {
    const f = byCode.get(code);
    return f ? foodNutrients(parseJson(f.per100g, null), parseJson(f.ext, null)) : {};
  };

  const ingredients: AdminRecipeIngredient[] = lines.map((l) => {
    const e = nutrientsOf(l.foodCode).energyKcal;
    const foodName = byCode.get(l.foodCode)?.name ?? l.foodCode;
    return {
      id: l.id,
      position: l.position,
      source: l.foodSource as FoodTableSource,
      code: l.foodCode,
      name: l.label.trim() || foodName,
      foodName,
      label: l.label,
      qty: l.qty,
      unitGrams: l.unitGrams,
      unit: (isIngredientUnit(l.unit) ? l.unit : "g") as IngredientUnit,
      grams: l.grams,
      note: l.note,
      energyKcal: typeof e === "number" ? Math.round((e * l.grams) / 100) : null,
    };
  });

  const nutrition = computeNutrition(lines.map((l) => ({ grams: l.grams, per100g: nutrientsOf(l.foodCode) })), r.servings);
  const catalog = await loadTags(db);
  const known = new Set(catalog.map((t) => t.key));
  const order = catalog.map((t) => t.key);
  const auto = tagsFromFoods(
    lines.map((l) => ({ name: byCode.get(l.foodCode)?.name ?? "", subject: byCode.get(l.foodCode)?.subject ?? "other" })),
    catalog.filter((t) => t.words.trim()).map((t) => ({ key: t.key, words: t.words })),
    order,
  ).filter((k) => known.has(k));
  const add = tagList(r.tagsAdd, known);
  const remove = tagList(r.tagsRemove, known);

  const hasImage = r.imageKey ? await photos.exists(r.imageKey) : false;
  const hasCandidate = await photos.exists(candidateKeyFor(id));

  return {
    id: r.id,
    country,
    categoryId: r.categoryId,
    mealId: r.mealId ?? "",
    title: r.title,
    description: r.description,
    status: r.status as RecipeStatus,
    servings: r.servings,
    difficulty: r.difficulty as DifficultyLevel,
    hasImage,
    updatedAt: r.updatedAt.toISOString(),
    prepMin: r.prepMin,
    cookMin: r.cookMin,
    imagePrompt: r.imagePrompt,
    imageKey: hasImage ? r.imageKey : null,
    hasCandidate,
    ingredients,
    seasonings: seasoningRows.map((x) => ({ id: x.id, position: x.position, name: x.name, qty: x.qty, unit: (isIngredientUnit(x.unit) ? x.unit : "qb") as IngredientUnit })),
    steps,
    benefits: listOf("benefit"),
    substitutions: listOf("substitution"),
    nutrition,
    tags: { auto, add, remove, final: finalTags(auto, add, remove, order), catalog: catalog.map((t) => ({ key: t.key, names: t.names })) },
    cost:
      r.costMinMinor != null && r.costMaxMinor != null && r.costCurrency && r.costCheckedAt
        ? { minMinor: r.costMinMinor, maxMinor: r.costMaxMinor, currency: r.costCurrency, sources: parseJson(r.costSources, []), note: r.costNote ?? "", ...(r.costSupermarket ? { supermarket: r.costSupermarket } : {}), checkedAt: r.costCheckedAt.toISOString() }
        : null,
    imageBrief: imageBrief({
      title: r.title,
      servings: r.servings,
      ingredients: ingredients.map((i) => ({ name: i.name, grams: i.grams })),
      steps: steps.map((s) => s.text),
      userPrompt: r.imagePrompt,
      seasonings: seasoningRows.map((x) => x.name),
    }),
  };
}

/** O que falta para publicar (lista vazia = pode publicar). */
export function publishProblems(r: AdminRecipe): string[] {
  const out: string[] = [];
  if (!r.title.trim()) out.push("title");
  if (r.ingredients.length === 0) out.push("ingredients");
  if (r.steps.length === 0) out.push("steps");
  if (r.prepMin + r.cookMin <= 0) out.push("time");
  return out;
}

export { isCountry };
