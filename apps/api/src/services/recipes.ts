/**
 * Módulo 5 (receitas) do lado da API.
 * Os nutrientes de cada receita são somados a partir das tabelas oficiais de alimentos (food_composition):
 * a da pessoa primeiro (INSA, EFSA, TACO...), depois CoFID e USDA. Nada é escrito à mão.
 */
import { and, eq } from "drizzle-orm";
import {
  adviseForPlate,
  allergenConflicts,
  dietConflict,
  emptyNutrients,
  foodTablesFor,
  ingredientDef,
  ingredientKeys,
  nutrientKeys,
  recipeAllergens,
  recipeHazards,
  recipePrice,
  type Country,
  type FoodCompositionEntry,
  type FoodTableSource,
  type HealthData,
  type Nutrients,
  type PlateFood,
  type Profile,
  type RecipeDef,
  type RecipeIngredientView,
  type RecipeState,
  type RecipeSummary,
  type RecipeView,
} from "@nutaveo/domain";
import type { Db } from "../db/client";
import { schema } from "../db/client";
import { getFood } from "./products";

const { recipeState } = schema;

/** As tabelas não mudam entre migrações: guarda o que já leu (por instância do Worker). */
const foodCache = new Map<string, FoodCompositionEntry | null>();

/** Lê (uma vez) todos os alimentos que as receitas usam. */
export async function loadRecipeFoods(db: Db): Promise<Map<string, FoodCompositionEntry | null>> {
  const missing = new Map<string, string[]>();
  // Todos os ingredientes conhecidos (receitas, artigos de desperdício e receitas propostas a partir da despensa).
  for (const key of ingredientKeys) {
    for (const [source, code] of Object.entries(ingredientDef(key).foods)) {
      if (!foodCache.has(`${source}:${code}`)) {
        const list = missing.get(source) ?? [];
        if (!list.includes(code)) list.push(code);
        missing.set(source, list);
      }
    }
  }
  for (const [source, codes] of missing) {
    const found = await Promise.all(codes.map((code) => getFood(db, source, code)));
    codes.forEach((code, i) => foodCache.set(`${source}:${code}`, found[i] ?? null));
  }
  return foodCache;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

type Line = { nutrients: Nutrients; source: RecipeIngredientView["source"]; foodName: string | null; gapFilled: boolean };

/** Nutrientes de uma quantidade de um ingrediente, pela ordem de tabelas do país. */
export function lineNutrients(key: Parameters<typeof ingredientDef>[0], grams: number, share: number, country: Country, foods: Map<string, FoodCompositionEntry | null>): Line {
  const def = ingredientDef(key);
  const zero = emptyNutrients();
  if (def.zero) return { nutrients: zero, source: "none", foodName: null, gapFilled: false };
  const candidates = foodTablesFor(country)
    .map((s: FoodTableSource) => {
      const code = def.foods[s];
      return code ? foods.get(`${s}:${code}`) : null;
    })
    .filter((f): f is FoodCompositionEntry => Boolean(f));
  const first = candidates[0];
  if (!first) return { nutrients: zero, source: "none", foodName: null, gapFilled: false };
  const factor = (grams / 100) * share;
  const nutrients = emptyNutrients();
  let gapFilled = false;
  for (const k of nutrientKeys) {
    let v = first.per100g[k];
    if (v === null || v === undefined) {
      const other = candidates.find((c) => c.per100g[k] !== null && c.per100g[k] !== undefined);
      v = other?.per100g[k] ?? 0;
      if (other) gapFilled = true;
    }
    nutrients[k] = v * factor;
  }
  return { nutrients, source: first.source, foodName: first.name, gapFilled };
}

export type RecipeContext = {
  country: Country;
  foods: Map<string, FoodCompositionEntry | null>;
  states: Map<string, RecipeState>;
  diet: Profile["diet"];
  health: HealthData | null;
};

export function compute(def: RecipeDef, ctx: RecipeContext) {
  const lines = def.ingredients.map((l) => ({ l, ...lineNutrients(l.key, l.grams, l.share ?? 1, ctx.country, ctx.foods) }));
  const total = emptyNutrients();
  for (const { nutrients } of lines) for (const k of nutrientKeys) total[k] += nutrients[k];
  const perServing = emptyNutrients();
  for (const k of nutrientKeys) perServing[k] = r1(total[k] / def.servings);
  return { lines, total, perServing };
}

const roundAll = (n: Nutrients): Nutrients => Object.fromEntries(nutrientKeys.map((k) => [k, r1(n[k])])) as Nutrients;

export function toRecipeSummary(def: RecipeDef, ctx: RecipeContext): RecipeSummary {
  const { perServing } = compute(def, ctx);
  return {
    slug: def.slug,
    categories: def.categories,
    prepMin: def.prepMin,
    cookMin: def.cookMin,
    servings: def.servings,
    difficulty: def.difficulty,
    price: recipePrice(ctx.country, def.priceEur),
    energyKcal: Math.round(perServing.energyKcal),
    allergens: recipeAllergens(def),
    state: ctx.states.get(def.slug) ?? { favorite: false, liked: false, toTry: false },
    conflicts: allergenConflicts(def, ctx.health),
    dietConflict: dietConflict(ctx.diet, def),
  };
}

export function toRecipeView(def: RecipeDef, ctx: RecipeContext): RecipeView {
  const { lines, total, perServing } = compute(def, ctx);
  // Conselhos do Módulo 3, por porção. Os nomes vão como "ing:<chave>" e a app traduz.
  const foods: PlateFood[] = lines
    .filter(({ l }) => !ingredientDef(l.key).zero)
    .map(({ l, nutrients }) => {
      const d = ingredientDef(l.key);
      const per = emptyNutrients();
      for (const k of nutrientKeys) per[k] = nutrients[k] / def.servings;
      return { name: `ing:${l.key}`, grams: Math.round((l.grams * (l.share ?? 1)) / def.servings), nutrients: per, allergens: d.allergens, tags: d.tags };
    });
  return {
    ...toRecipeSummary(def, ctx),
    ingredients: lines.map(({ l, nutrients, source, foodName, gapFilled }) => ({
      key: l.key,
      grams: l.grams,
      qty: l.qty ?? null,
      nutrients: roundAll(nutrients),
      source,
      foodName,
      gapFilled,
      allergens: ingredientDef(l.key).allergens,
    })),
    perServing,
    total: roundAll(total),
    advice: adviseForPlate({ analysis: { isFood: true, confidence: "high", foods }, diet: ctx.diet, health: ctx.health }),
    hazards: recipeHazards(def),
    usedHealthData: ctx.health !== null,
  };
}

export async function recipeStates(db: Db, userId: string): Promise<Map<string, RecipeState>> {
  const rows = await db.select().from(recipeState).where(eq(recipeState.userId, userId));
  return new Map(rows.map((r) => [r.slug, { favorite: r.favorite, liked: r.liked, toTry: r.toTry }]));
}

/** Guarda as marcas; apaga a linha quando ficam todas a falso. */
export async function saveRecipeState(db: Db, userId: string, slug: string, patch: Partial<RecipeState>): Promise<RecipeState> {
  const [existing] = await db.select().from(recipeState).where(and(eq(recipeState.userId, userId), eq(recipeState.slug, slug)));
  const next: RecipeState = {
    favorite: patch.favorite ?? existing?.favorite ?? false,
    liked: patch.liked ?? existing?.liked ?? false,
    toTry: patch.toTry ?? existing?.toTry ?? false,
  };
  if (!next.favorite && !next.liked && !next.toTry) {
    if (existing) await db.delete(recipeState).where(eq(recipeState.id, existing.id));
    return next;
  }
  await db
    .insert(recipeState)
    .values({ userId, slug, ...next })
    .onConflictDoUpdate({ target: [recipeState.userId, recipeState.slug], set: { ...next, updatedAt: new Date() } });
  return next;
}

