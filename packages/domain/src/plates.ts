/**
 * Módulo 3: leitura de prato.
 *
 * Analogia: a IA é o olho (vê os alimentos e pesa-os a olho); estas regras são o
 * livro de consulta (decidem o conselho a partir do perfil). O olho nunca vê o perfil.
 *
 * Linguagem sempre informativa: "este prato tem muito sal", nunca "não coma" nem doses.
 */
import { allergens, type Allergen, type HealthCondition, type Profile } from "./index";

/** Números de negócio do Módulo 3. Mudar aqui (e publicar). */
export const PLATE_LIMITS = {
  /** Assinantes: travão contra abusos (cada leitura custa ~0,02 € de IA). */
  dailyForSubscribers: 30,
  /** As fotos apagam-se sozinhas ao fim destes dias; o resultado em texto fica. */
  photoRetentionDays: 30,
  /** Tamanho máximo da foto já reduzida pela app. */
  maxPhotoBytes: 5 * 1024 * 1024,
} as const;

export const photoTypes = ["image/jpeg", "image/png", "image/webp"] as const;
export type PhotoType = (typeof photoTypes)[number];

/** Nutrientes de um alimento ou do prato inteiro (valores estimados). */
export const nutrientKeys = [
  "energyKcal",
  "proteinG",
  "carbsG",
  "sugarsG",
  "fatG",
  "saturatedFatG",
  "fiberG",
  "saltG",
  "calciumMg",
  "ironMg",
  "potassiumMg",
  "magnesiumMg",
] as const;
export type NutrientKey = (typeof nutrientKeys)[number];
export type Nutrients = Record<NutrientKey, number>;

/** Marcas que ajudam as regras (dieta, processados). */
export const foodTags = ["meat", "processed_meat", "fish", "seafood", "dairy", "egg", "fried", "added_sugar", "whole_grain", "vegetable", "fruit", "legume"] as const;
export type FoodTag = (typeof foodTags)[number];

export type PlateFood = {
  /** Nome no idioma da pessoa (ex.: "Bacalhau cozido"). */
  name: string;
  /** Quantidade estimada em gramas (a pessoa pode corrigir). */
  grams: number;
  nutrients: Nutrients;
  allergens: Allergen[];
  tags: FoodTag[];
};

export type PlateAnalysis = {
  /** false quando a foto não é um prato de comida. */
  isFood: boolean;
  /** Quão segura está a leitura. */
  confidence: "low" | "medium" | "high";
  foods: PlateFood[];
};

export const emptyNutrients = (): Nutrients => Object.fromEntries(nutrientKeys.map((k) => [k, 0])) as Nutrients;

export function sumNutrients(foods: Pick<PlateFood, "nutrients">[]): Nutrients {
  const total = emptyNutrients();
  for (const f of foods) for (const k of nutrientKeys) total[k] += f.nutrients[k] ?? 0;
  for (const k of nutrientKeys) total[k] = Math.round(total[k] * 10) / 10;
  return total;
}

/** A pessoa corrigiu a quantidade: os nutrientes acompanham na mesma proporção. */
export function scaleFood(food: PlateFood, grams: number): PlateFood {
  const ratio = food.grams > 0 ? grams / food.grams : 0;
  const nutrients = emptyNutrients();
  for (const k of nutrientKeys) nutrients[k] = Math.round(food.nutrients[k] * ratio * 10) / 10;
  return { ...food, grams, nutrients };
}

/**
 * Valores de referência por refeição (cerca de 1/3 do dia), a partir da OMS e da EFSA:
 * sal < 5 g/dia, açúcares livres < 10% da energia, gordura saturada < 20 g/dia, fibra 25 g/dia.
 */
export const MEAL_REFERENCE = {
  saltHigh: 2,
  saltHypertension: 1.5,
  sugarsHigh: 15,
  sugarsDiabetes: 10,
  carbsDiabetes: 60,
  saturatedFatHigh: 7,
  saturatedFatCholesterol: 5,
  fiberGood: 8,
  proteinGood: 20,
  energyHigh: 900,
} as const;

export const adviceCodes = [
  "salt_high",
  "sugars_high",
  "satfat_high",
  "energy_high",
  "fiber_good",
  "protein_good",
  "processed_meat",
  "diabetes_carbs",
  "diabetes_sugars",
  "diabetes_balance",
  "hypertension_salt",
  "hypertension_ok",
  "cholesterol_satfat",
  "celiac_gluten",
  "lactose_milk",
  "allergy",
  "diet_conflict",
  "low_confidence",
] as const;
export type AdviceCode = (typeof adviceCodes)[number];

export type Advice = {
  code: AdviceCode;
  /** good = ponto a favor; info = para saber; attention = merece atenção. */
  level: "good" | "info" | "attention";
  /** Valores para o texto (ex.: gramas, nomes dos alimentos, alergénio). */
  params?: Record<string, string | number>;
};

export type AdviceInput = {
  analysis: PlateAnalysis;
  diet: Profile["diet"];
  /** null quando não há consentimento de saúde ou não há dados. */
  health: { conditions: HealthCondition[]; allergies: Allergen[] } | null;
};

const r1 = (n: number) => Math.round(n * 10) / 10;
const names = (foods: PlateFood[]) => foods.map((f) => f.name).join(", ");

/** Os conselhos para um prato, pela ordem em que aparecem (atenção primeiro). */
export function adviseForPlate({ analysis, diet, health }: AdviceInput): Advice[] {
  const out: Advice[] = [];
  const total = sumNutrients(analysis.foods);
  const conditions = new Set(health?.conditions ?? []);
  const diabetes = ["diabetes_type1", "diabetes_type2", "diabetes_gestational", "prediabetes"].some((c) => conditions.has(c as HealthCondition));
  const ref = MEAL_REFERENCE;

  // Alergias e intolerâncias: o mais importante vem primeiro.
  for (const allergen of health?.allergies ?? []) {
    const foods = analysis.foods.filter((f) => f.allergens.includes(allergen));
    if (foods.length) out.push({ code: "allergy", level: "attention", params: { allergen, foods: names(foods) } });
  }
  if (conditions.has("celiac_disease") && !health?.allergies.includes("gluten")) {
    const foods = analysis.foods.filter((f) => f.allergens.includes("gluten"));
    if (foods.length) out.push({ code: "celiac_gluten", level: "attention", params: { foods: names(foods) } });
  }
  if (conditions.has("lactose_intolerance")) {
    const foods = analysis.foods.filter((f) => f.allergens.includes("milk"));
    if (foods.length) out.push({ code: "lactose_milk", level: "attention", params: { foods: names(foods) } });
  }

  if (diabetes) {
    if (total.carbsG > ref.carbsDiabetes) out.push({ code: "diabetes_carbs", level: "attention", params: { grams: r1(total.carbsG) } });
    if (total.sugarsG > ref.sugarsDiabetes) out.push({ code: "diabetes_sugars", level: "attention", params: { grams: r1(total.sugarsG) } });
    out.push({ code: "diabetes_balance", level: "info", params: { carbs: r1(total.carbsG), fiber: r1(total.fiberG) } });
  } else if (total.sugarsG > ref.sugarsHigh) {
    out.push({ code: "sugars_high", level: "attention", params: { grams: r1(total.sugarsG) } });
  }

  if (conditions.has("hypertension")) {
    out.push(
      total.saltG > ref.saltHypertension
        ? { code: "hypertension_salt", level: "attention", params: { grams: r1(total.saltG) } }
        : { code: "hypertension_ok", level: "good", params: { grams: r1(total.saltG) } },
    );
  } else if (total.saltG > ref.saltHigh) {
    out.push({ code: "salt_high", level: "attention", params: { grams: r1(total.saltG) } });
  }

  if (conditions.has("high_cholesterol") && total.saturatedFatG > ref.saturatedFatCholesterol) {
    out.push({ code: "cholesterol_satfat", level: "attention", params: { grams: r1(total.saturatedFatG) } });
  } else if (total.saturatedFatG > ref.saturatedFatHigh) {
    out.push({ code: "satfat_high", level: "attention", params: { grams: r1(total.saturatedFatG) } });
  }

  const processed = analysis.foods.filter((f) => f.tags.includes("processed_meat"));
  if (processed.length) out.push({ code: "processed_meat", level: "info", params: { foods: names(processed) } });

  const conflict = dietConflicts(diet, analysis.foods);
  if (conflict.length) out.push({ code: "diet_conflict", level: "info", params: { diet: diet!, foods: names(conflict) } });

  if (total.energyKcal > ref.energyHigh) out.push({ code: "energy_high", level: "info", params: { kcal: Math.round(total.energyKcal) } });
  if (total.fiberG >= ref.fiberGood) out.push({ code: "fiber_good", level: "good", params: { grams: r1(total.fiberG) } });
  if (total.proteinG >= ref.proteinGood) out.push({ code: "protein_good", level: "good", params: { grams: r1(total.proteinG) } });
  if (analysis.confidence === "low") out.push({ code: "low_confidence", level: "info" });

  const order = { attention: 0, info: 1, good: 2 } as const;
  return out.map((a, i) => ({ a, i })).sort((x, y) => order[x.a.level] - order[y.a.level] || x.i - y.i).map((x) => x.a);
}

const notAllowed: Record<NonNullable<Profile["diet"]>, FoodTag[]> = {
  omnivore: [],
  pescatarian: ["meat", "processed_meat"],
  vegetarian: ["meat", "processed_meat", "fish", "seafood"],
  vegan: ["meat", "processed_meat", "fish", "seafood", "dairy", "egg"],
};

function dietConflicts(diet: Profile["diet"], foods: PlateFood[]): PlateFood[] {
  if (!diet) return [];
  const bad = notAllowed[diet];
  return foods.filter((f) => f.tags.some((t) => bad.includes(t)));
}

/** Resumo para a lista do histórico. */
export type PlateReadingSummary = {
  id: string;
  createdAt: string;
  foods: string[];
  energyKcal: number;
  hasPhoto: boolean;
};

/** Uma leitura completa, como a app a recebe. */
export type PlateReadingView = {
  id: string;
  createdAt: string;
  foods: PlateFood[];
  totals: Nutrients;
  confidence: PlateAnalysis["confidence"];
  advice: Advice[];
  /** false quando a foto já foi apagada (passou o prazo). */
  hasPhoto: boolean;
  /** Os conselhos usaram dados de saúde? (false sem consentimento.) */
  usedHealthData: boolean;
};

export const isAllergen = (v: string): v is Allergen => (allergens as readonly string[]).includes(v);
