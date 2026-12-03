/**
 * Módulo 7 (desperdício alimentar) do lado da API.
 *
 * Artigos: as contas são as das receitas (tabelas oficiais), mais a comparação "parte que se deita fora" vs alimento.
 * Despensa: a IA lê a foto e propõe receitas; os nutrientes são calculados aqui, nas tabelas, só para os ingredientes
 * que a Nutaveo conhece (os outros ficam de fora e a receita diz que os valores são parciais).
 * O perfil (alergias, dieta) nunca vai para a IA: os avisos são calculados aqui, depois.
 */
import { and, desc, eq, gt } from "drizzle-orm";
import {
  WASTE_LIMITS,
  asRecipeDef,
  cleanItemName,
  emptyNutrients,
  foodTablesFor,
  higherInScrap,
  ingredientDef,
  itemNameKey,
  matchArticles,
  matchRecipes,
  nutrientKeys,
  pantryStaples,
  recipes,
  type Allergen,
  type Country,
  type FoodCompositionEntry,
  type FoodTag,
  type HealthCondition,
  type IngredientKey,
  type Nutrients,
  type PantryArea,
  type PantryItem,
  type Profile,
  type WasteArticleDef,
  type WasteArticleSummary,
  type WasteArticleView,
  type WasteCompare,
  type WasteRecipe,
  type WasteScanSummary,
  type WasteScanView,
} from "@nutaveo/domain";
import { allergens as allAllergens } from "@nutaveo/domain";
import type { SuggestedRecipe } from "../vision/products";
import type { Db } from "../db/client";
import { schema } from "../db/client";
import { getFood } from "./products";
import { lineNutrients, toRecipeSummary, toRecipeView, type RecipeContext } from "./recipes";

const { wasteScan } = schema;
const DAY = 24 * 60 * 60 * 1000;

// ---------- Artigos ----------

export function toWasteSummary(def: WasteArticleDef, ctx: RecipeContext): WasteArticleSummary {
  const s = toRecipeSummary(asRecipeDef(def), ctx);
  return {
    slug: def.slug,
    category: def.category,
    prepMin: def.prepMin,
    cookMin: def.cookMin,
    difficulty: def.difficulty,
    keepDays: def.keepDays,
    keepPlace: def.keepPlace,
    energyKcal: s.energyKcal,
    allergens: s.allergens,
    conflicts: s.conflicts,
    dietConflict: s.dietConflict,
  };
}

async function pickFood(db: Db, ref: Partial<Record<string, string>>, country: Country): Promise<FoodCompositionEntry | null> {
  for (const source of foodTablesFor(country)) {
    const code = ref[source];
    if (!code) continue;
    const f = await getFood(db, source, code);
    if (f) return f;
  }
  return null;
}

async function loadCompare(db: Db, def: WasteArticleDef, country: Country): Promise<WasteCompare | null> {
  if (!def.compare) return null;
  const [scrap, whole] = await Promise.all([pickFood(db, def.compare.scrap, country), pickFood(db, def.compare.whole, country)]);
  if (!scrap || !whole) return null;
  const shape = (f: FoodCompositionEntry) => ({ source: f.source, name: f.name, per100g: f.per100g as Record<string, number | null> });
  return { scrap: shape(scrap), whole: shape(whole), higher: higherInScrap(scrap.per100g, whole.per100g) };
}

export async function toWasteView(db: Db, def: WasteArticleDef, ctx: RecipeContext): Promise<WasteArticleView> {
  const view = toRecipeView(asRecipeDef(def), ctx);
  return {
    ...view,
    category: def.category,
    keepDays: def.keepDays,
    keepPlace: def.keepPlace,
    scrap: def.scrap,
    compare: await loadCompare(db, def, ctx.country),
    relatedRecipes: def.relatedRecipes ?? [],
  };
}

// ---------- Despensa ----------

export type StoredRecipe = Omit<WasteRecipe, "conflicts" | "dietConflict">;
type Suggestions = { count: number; runs: number; recipes: StoredRecipe[] };

const newId = (p: string) => `${p}_${crypto.randomUUID().replace(/-/g, "")}`;

export const itemId = () => newId("itm");

/** Junta itens novos aos que já existem (mesmo nome = o mesmo item). */
export function mergeItems(current: PantryItem[], found: { name: string; key: PantryItem["key"]; qty: string | null; useSoon: boolean }[], area: PantryArea): PantryItem[] {
  const out = [...current];
  for (const f of found) {
    const name = cleanItemName(f.name);
    if (!name) continue;
    const k = itemNameKey(name);
    const same = out.find((i) => itemNameKey(i.name) === k);
    if (same) {
      same.useSoon = same.useSoon || f.useSoon;
      same.key = same.key ?? f.key;
      same.qty = same.qty ?? f.qty;
    } else if (out.length < WASTE_LIMITS.maxItems) {
      out.push({ id: itemId(), name, key: f.key, area, qty: f.qty, useSoon: f.useSoon });
    }
  }
  return out;
}

const staple = /^(sal|salt|sel|pimenta|pepper|pimienta|azeite|aceite|olive oil|oleo|oil|vinagre|vinegar|agua|water)\b/;
const isStaple = (name: string, key: IngredientKey | null) => (key !== null && pantryStaples.includes(key)) || staple.test(itemNameKey(name));

function onList(items: readonly PantryItem[], name: string, key: IngredientKey | null): boolean {
  const n = itemNameKey(name);
  return items.some((i) => {
    const m = itemNameKey(i.name);
    return (key !== null && i.key === key) || m === n || n.includes(m) || m.includes(n);
  });
}

/** Transforma a receita proposta pela IA numa receita completa: o que há e o que falta, e os nutrientes pelas tabelas. */
export function buildRecipe(sr: SuggestedRecipe, items: readonly PantryItem[], country: Country, foods: Map<string, FoodCompositionEntry | null>): StoredRecipe {
  const total = emptyNutrients();
  let mapped = 0;
  let partial = false;
  const allergens = new Set<Allergen>();
  const ingredients = sr.ingredients.map((i) => {
    const key = i.key;
    const have = onList(items, i.name, key) || isStaple(i.name, key) || (i.have && key === null && (i.grams ?? 0) <= 5);
    for (const a of i.allergens) allergens.add(a);
    if (key) for (const a of ingredientDef(key).allergens) allergens.add(a);
    if (key && i.grams !== null && i.grams > 0) {
      const line = lineNutrients(key, i.grams, 1, country, foods);
      if (line.source === "none" && !ingredientDef(key).zero) partial = true;
      else if (line.source !== "none") {
        mapped++;
        for (const k of nutrientKeys) total[k] += line.nutrients[k];
      }
    } else if (!(key && ingredientDef(key).zero)) {
      partial = true;
    }
    return { name: cleanItemName(i.name), key, grams: i.grams === null ? null : Math.round(i.grams), qty: i.qty, have, allergens: [...i.allergens] };
  });
  const perServing: Nutrients | null =
    mapped === 0 ? null : (Object.fromEntries(nutrientKeys.map((k) => [k, Math.round((total[k] / sr.servings) * 10) / 10])) as Nutrients);
  return {
    title: sr.title,
    description: sr.description,
    prepMin: sr.prepMin,
    cookMin: sr.cookMin,
    servings: sr.servings,
    usesFirst: sr.usesFirst.filter((n) => onList(items, n, null)),
    ingredients,
    steps: sr.steps,
    safety: sr.safety,
    perServing,
    partial,
    allergens: allAllergens.filter((a) => allergens.has(a)),
  };
}

const notAllowed: Record<NonNullable<Profile["diet"]>, FoodTag[]> = {
  omnivore: [],
  pescatarian: ["meat", "processed_meat"],
  vegetarian: ["meat", "processed_meat", "fish", "seafood"],
  vegan: ["meat", "processed_meat", "fish", "seafood", "dairy", "egg"],
};

/** Junta os avisos do perfil (só aqui, nunca na IA). */
export function withProfile(r: StoredRecipe, health: { conditions: HealthCondition[]; allergies: Allergen[] } | null, diet: Profile["diet"]): WasteRecipe {
  const mine = new Set<Allergen>(health?.allergies ?? []);
  if (health?.conditions.includes("celiac_disease")) mine.add("gluten");
  if (health?.conditions.includes("lactose_intolerance")) mine.add("milk");
  const tags = new Set(r.ingredients.flatMap((i) => (i.key ? ingredientDef(i.key).tags : [])));
  return {
    ...r,
    conflicts: health ? r.allergens.filter((a) => mine.has(a)) : [],
    dietConflict: diet !== null && notAllowed[diet].some((t) => tags.has(t)),
  };
}

export function parseItems(row: typeof wasteScan.$inferSelect): PantryItem[] {
  return JSON.parse(row.items) as PantryItem[];
}

export function parseSuggestions(row: typeof wasteScan.$inferSelect): Suggestions | null {
  return row.suggestions ? (JSON.parse(row.suggestions) as Suggestions) : null;
}

export function toScanView(row: typeof wasteScan.$inferSelect, health: { conditions: HealthCondition[]; allergies: Allergen[] } | null, diet: Profile["diet"]): WasteScanView {
  const items = parseItems(row);
  const s = parseSuggestions(row);
  return {
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    photos: row.photos,
    items,
    matches: matchRecipes(items, recipes),
    articles: matchArticles(items),
    suggestions: s && row.suggestionsAt ? { count: s.count, createdAt: row.suggestionsAt.toISOString(), recipes: s.recipes.map((r) => withProfile(r, health, diet)) } : null,
  };
}

export function toScanSummary(row: typeof wasteScan.$inferSelect): WasteScanSummary {
  return { id: row.id, createdAt: row.createdAt.toISOString(), items: parseItems(row).length, recipes: parseSuggestions(row)?.recipes.length ?? 0 };
}

/** Leituras novas nas últimas 24 horas (limite diário dos assinantes). */
export async function scansLast24h(db: Db, userId: string, now = new Date()): Promise<number> {
  const rows = await db.select({ id: wasteScan.id }).from(wasteScan).where(and(eq(wasteScan.userId, userId), gt(wasteScan.createdAt, new Date(now.getTime() - DAY))));
  return rows.length;
}

/** Pedidos de receitas nas últimas 24 horas (todas as leituras da pessoa). */
export async function recipeRunsLast24h(db: Db, userId: string, now = new Date()): Promise<number> {
  const rows = await db.select({ suggestions: wasteScan.suggestions }).from(wasteScan).where(and(eq(wasteScan.userId, userId), gt(wasteScan.suggestionsAt, new Date(now.getTime() - DAY))));
  return rows.reduce((n, r) => n + (r.suggestions ? (JSON.parse(r.suggestions) as Suggestions).runs : 0), 0);
}

export async function listScans(db: Db, userId: string) {
  return db.select().from(wasteScan).where(eq(wasteScan.userId, userId)).orderBy(desc(wasteScan.createdAt)).limit(WASTE_LIMITS.maxScans);
}

/** Mantém só as últimas leituras de cada pessoa. */
export async function trimScans(db: Db, userId: string): Promise<void> {
  const rows = await db.select({ id: wasteScan.id }).from(wasteScan).where(eq(wasteScan.userId, userId)).orderBy(desc(wasteScan.createdAt)).offset(WASTE_LIMITS.maxScans);
  for (const r of rows) await db.delete(wasteScan).where(eq(wasteScan.id, r.id));
}
