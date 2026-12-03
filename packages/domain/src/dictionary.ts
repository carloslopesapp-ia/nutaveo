/**
 * Módulo 6: regras partilhadas do dicionário de alimentos (API e app).
 *
 * Só informa. Os "destaques" seguem as regras de rotulagem da UE (Regulamento 1924/2006) para dizer
 * "fonte de" ou "baixo em": são factos sobre 100 g do alimento, nunca doses nem recomendações pessoais.
 */
import type { FoodGroup, FoodSubject } from "./foodGroups";
import { hazardsForPlate, type HazardSlug } from "./hazards";
import type { FoodTag, NutrientKey } from "./plates";
import type { FoodTableSource, PartialNutrients } from "./supermarket";

export const DICTIONARY_LIMITS = { pageSize: 30, maxPageSize: 60, maxQuery: 80 } as const;

export type FoodListItem = {
  source: FoodTableSource;
  code: string;
  name: string;
  subject: FoodSubject;
  group: FoodGroup;
  energyKcal: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
};

export type FoodListResponse = { items: FoodListItem[]; total: number; offset: number };
export type FoodDetail = Omit<FoodListItem, "energyKcal" | "proteinG" | "carbsG" | "fatG"> & {
  per100g: PartialNutrients;
};
/** Quantos alimentos há em cada prateleira (para a grelha de entrada). */
export type FoodsOverview = { source: FoodTableSource; total: number; subjects: Partial<Record<FoodSubject, number>> };

export const highlightCodes = [
  "protein_high",
  "protein_source",
  "fiber_high",
  "fiber_source",
  "low_fat",
  "low_saturated_fat",
  "low_sugar",
  "low_salt",
  "calcium_source",
  "iron_source",
  "potassium_source",
  "magnesium_source",
] as const;
export type HighlightCode = (typeof highlightCodes)[number];

/**
 * Destaques por 100 g, com os limites da UE para alimentos sólidos (fonte = 15 % dos valores de referência).
 * Só olha para nutrientes que a tabela mediu: se faltar, não afirma nada.
 */
export function nutrientHighlights(n: PartialNutrients): HighlightCode[] {
  const out: HighlightCode[] = [];
  const kcal = n.energyKcal;
  if (n.proteinG != null && kcal != null && kcal > 0) {
    const share = (n.proteinG * 4) / kcal;
    if (share >= 0.2) out.push("protein_high");
    else if (share >= 0.12) out.push("protein_source");
  }
  if (n.fiberG != null) {
    if (n.fiberG >= 6) out.push("fiber_high");
    else if (n.fiberG >= 3) out.push("fiber_source");
  }
  if (n.fatG != null && n.fatG <= 3) out.push("low_fat");
  if (n.saturatedFatG != null && n.saturatedFatG <= 1.5 && (n.fatG ?? 0) > 3) out.push("low_saturated_fat");
  if (n.sugarsG != null && n.sugarsG <= 5) out.push("low_sugar");
  if (n.saltG != null && n.saltG <= 0.3) out.push("low_salt");
  if (n.calciumMg != null && n.calciumMg >= 120) out.push("calcium_source");
  if (n.ironMg != null && n.ironMg >= 2.1) out.push("iron_source");
  if (n.potassiumMg != null && n.potassiumMg >= 300) out.push("potassium_source");
  if (n.magnesiumMg != null && n.magnesiumMg >= 56) out.push("magnesium_source");
  return out;
}

/** Marcas do Módulo 3 equivalentes a cada prateleira, para reaproveitar as ligações aos perigos (Módulo 10). */
const tagsOfSubject: Partial<Record<FoodSubject, FoodTag[]>> = {
  beef: ["meat"], pork: ["meat"], lamb: ["meat"], chicken: ["meat"], turkey: ["meat"], duck: ["meat"], game: ["meat"], offal: ["meat"],
  cured: ["processed_meat"], sausage: ["processed_meat"],
  salmon: ["fish"], tuna: ["fish"], cod: ["fish"], oily: ["fish"], whitefish: ["fish"],
  shrimp: ["seafood"], shellfish: ["seafood"], squid: ["seafood"],
  eggs: ["egg"], milk: ["dairy"], cheese: ["dairy"], yoghurt: ["dairy"], butter: ["dairy"],
  vegetables: ["vegetable"], fruit: ["fruit"], legumes: ["legume"], cereals: ["whole_grain"], sweets: ["added_sugar"],
};

/** Fichas de perigos alimentares (Módulo 10) que fazem sentido para esta prateleira. */
export function hazardsForSubject(subject: FoodSubject): HazardSlug[] {
  const tags = tagsOfSubject[subject];
  return tags ? hazardsForPlate([tags]) : [];
}

/** Linhas da tabela completa, pela ordem em que as mostramos. */
export const detailNutrientKeys: NutrientKey[] = [
  "energyKcal", "proteinG", "carbsG", "sugarsG", "fatG", "saturatedFatG", "fiberG", "saltG", "calciumMg", "ironMg", "potassiumMg", "magnesiumMg",
];
