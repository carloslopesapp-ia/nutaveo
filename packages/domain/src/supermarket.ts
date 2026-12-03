/**
 * Módulo 4: supermercado.
 *
 * Analogia: o supermercado tem duas portas.
 * - Frescos (peixe, carne, fruta): não há rótulo, por isso a app olha para o produto e
 *   vai buscar os números à tabela oficial de composição do país (o "livro" de cada país).
 * - Embalados: já há rótulo e código de barras, por isso a app lê o que lá está.
 *
 * Todos os nutrientes deste módulo são por 100 g (ou 100 ml nas bebidas), como nos rótulos.
 * Linguagem sempre informativa: "tem muito sal", nunca "não coma".
 */
import { allergens, type Allergen } from "./index";
import type { Country } from "./markets";
import { nutrientKeys, type Nutrients } from "./plates";

/** Números de negócio do Módulo 4. Mudar aqui (e publicar). */
export const PRODUCT_LIMITS = {
  /** Assinantes: travão contra abusos (uma leitura com IA custa ~0,02 €). */
  dailyForSubscribers: 60,
  /** As fotos das leituras apagam-se ao fim destes dias (as dos interesses ficam). */
  photoRetentionDays: 30,
  maxPhotoBytes: 5 * 1024 * 1024,
  /** Itens máximos por lista (interesses e compras), contra abusos. */
  maxListItems: 500,
  maxSupermarkets: 50,
} as const;

export const productKinds = ["fresh", "packaged"] as const;
export type ProductKind = (typeof productKinds)[number];

/**
 * De onde vêm os números. A app mostra sempre a fonte.
 * insa (PT), bedca (ES), taco (BR), cofid (UK), usda (US): tabelas oficiais.
 * efsa: base europeia da EFSA (dados de Espanha), usada em Espanha enquanto a BEDCA não autorizar.
 * off: Open Food Facts (código de barras). label: lido do rótulo pela IA. estimate: estimativa da IA.
 */
export const nutritionSources = ["insa", "bedca", "efsa", "taco", "cofid", "usda", "off", "label", "estimate"] as const;
export type NutritionSource = (typeof nutritionSources)[number];
export type FoodTableSource = Extract<NutritionSource, "insa" | "bedca" | "efsa" | "taco" | "cofid" | "usda">;

/** A tabela de cada país. Espanha: a BEDCA exige autorização expressa, por isso usa os dados de Espanha da EFSA. */
export const officialFoodTable: Record<Country, FoodTableSource> = { PT: "insa", ES: "efsa", BR: "taco", GB: "cofid", US: "usda" };

/**
 * Tabelas em uso (ver docs/MODULO-4.md):
 * - CoFID = Open Government Licence v3; USDA FoodData Central = domínio público (CC0).
 * - INSA: o ficheiro pede a fonte visível; EFSA: reutilização autorizada citando a EFSA;
 *   TACO: descarga livre sem termos. O uso comercial destas três ainda não foi confirmado
 *   por escrito (Carlos decidiu avançar em 2026-12-03 e pedir confirmação por email).
 * A BEDCA fica de fora: exige autorização expressa da AESAN.
 */
export const LICENSED_FOOD_TABLES: readonly FoodTableSource[] = ["insa", "efsa", "taco", "cofid", "usda"];

/**
 * Algumas tabelas não têm todos os nutrientes (ex.: a TACO não tem açúcares). Na base fica null;
 * a API completa esses buracos com a estimativa da IA para o mesmo produto, para nunca mostrar
 * "0 g de açúcar" numa fruta só porque a tabela não mediu.
 */
export type PartialNutrients = { [K in keyof Nutrients]: number | null };
export function fillNutrientGaps(per100: PartialNutrients, fallback: Nutrients): Nutrients {
  return Object.fromEntries(nutrientKeys.map((k) => [k, per100[k] ?? fallback[k] ?? 0])) as Nutrients;
}

/** Ordem de procura num país: a tabela do país (se autorizada), depois CoFID e USDA. */
export function foodTablesFor(country: Country, licensed: readonly FoodTableSource[] = LICENSED_FOOD_TABLES): FoodTableSource[] {
  const order: FoodTableSource[] = [officialFoodTable[country], "cofid", "usda"];
  return [...new Set(order)].filter((s) => licensed.includes(s));
}

/** Uma linha da tabela de composição (por 100 g de parte comestível). */
export type FoodCompositionEntry = {
  source: FoodTableSource;
  code: string;
  name: string;
  /** null = a tabela não tem este nutriente. */
  per100g: PartialNutrients;
};

// ---------- Semáforo (por 100 g / 100 ml) ----------

/**
 * Limites do semáforo da FSA (Reino Unido, "front of pack"), usados também como referência
 * educativa nos outros países. Até "low" = verde; acima de "high" = vermelho; entre = amarelo.
 */
export const TRAFFIC_LIGHT = {
  food: { fatG: [3, 17.5], saturatedFatG: [1.5, 5], sugarsG: [5, 22.5], saltG: [0.3, 1.5] },
  drink: { fatG: [1.5, 8.75], saturatedFatG: [0.75, 2.5], sugarsG: [2.5, 11.25], saltG: [0.3, 0.75] },
} as const;
export type TrafficKey = keyof (typeof TRAFFIC_LIGHT)["food"];
export const trafficKeys = Object.keys(TRAFFIC_LIGHT.food) as TrafficKey[];
export type TrafficColor = "low" | "medium" | "high";

export function trafficLights(per100: Nutrients, isDrink = false): Record<TrafficKey, TrafficColor> {
  const t = TRAFFIC_LIGHT[isDrink ? "drink" : "food"];
  const out = {} as Record<TrafficKey, TrafficColor>;
  for (const k of trafficKeys) {
    const [low, high] = t[k];
    const v = per100[k];
    out[k] = v <= low ? "low" : v > high ? "high" : "medium";
  }
  return out;
}

// ---------- Validade ----------

/**
 * use_by = "Consumir até" (segurança: depois desta data não se deve comer).
 * best_before = "Consumir de preferência antes de" (qualidade: pode estar bom depois).
 */
export const expiryKinds = ["use_by", "best_before"] as const;
export type ExpiryKind = (typeof expiryKinds)[number];
export type Expiry = { date: string; kind: ExpiryKind };
export type ExpiryStatus = { daysLeft: number; state: "ok" | "soon" | "today" | "expired" };

const DAY = 24 * 60 * 60 * 1000;
export const isIsoDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);

/** Dias que faltam, contados no dia de calendário da pessoa (`today` = "AAAA-MM-DD"). */
export function expiryStatus(date: string, today: string): ExpiryStatus {
  const daysLeft = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY);
  const state = daysLeft < 0 ? "expired" : daysLeft === 0 ? "today" : daysLeft <= 3 ? "soon" : "ok";
  return { daysLeft, state };
}

// ---------- Aditivos (a base e as regras estão em additives.ts, só na API) ----------

/** Funções tecnológicas (para traduzir a categoria). */
export const additiveFunctions = [
  "colour", "preservative", "thickener", "acidity_regulator", "sweetener", "antioxidant", "flavour_enhancer", "emulsifier",
  "anticaking", "glazing", "colour_stabiliser", "humectant", "raising", "stabiliser", "gelling", "firming", "salt_substitute",
  "antifoaming", "flour_treatment", "foaming", "fibre", "carrier", "chelating",
] as const;
export type AdditiveFunction = (typeof additiveFunctions)[number];

/** Grupos de "quem deve ter cuidado" de um aditivo, para cruzar com o perfil. */
export const additiveGroups = ["children", "pregnancy", "babies", "asthma", "allergy", "kidney", "heart", "hypertension", "gut", "pku", "gout", "thyroid", "vegan", "vegetarian", "sulphites"] as const;
export type AdditiveGroup = (typeof additiveGroups)[number];

// ---------- Conselhos para um produto (por 100 g) ----------

export const productAdviceCodes = [
  "allergy",
  "celiac_gluten",
  "lactose_milk",
  "diabetes_sugars",
  "diabetes_carbs",
  "hypertension_salt",
  "cholesterol_satfat",
  "light_high",
  "light_all_low",
  "fiber_source",
  "protein_source",
  "additive_diet",
  "additive_allergy",
  "additive_hypertension",
  "additive_banned",
  "additive_caution",
] as const;
export type ProductAdviceCode = (typeof productAdviceCodes)[number];
export type ProductAdvice = { code: ProductAdviceCode; level: "good" | "info" | "attention"; params?: Record<string, string | number> };

/** Um aditivo encontrado no produto, como a app o mostra. */
export type ProductAdditive = {
  code: string;
  /** null quando não está na base da Nutaveo (mostra-se só o código). */
  name: string | null;
  functions: AdditiveFunction[];
  caution: boolean;
  bannedEU: boolean;
  /** Texto "quem deve ter cuidado" (pt-PT) quando há. */
  whoShouldAvoid: string | null;
  /** Toca à pessoa (perfil)? */
  personal: boolean;
};

// ---------- Comparar dois frescos ----------

export type CompareRow = { key: (typeof nutrientKeys)[number]; a: number; b: number; more: "a" | "b" | "same" };

/** Lado a lado por 100 g; "same" quando a diferença é menor que 5% (ou quase zero). */
export function compareNutrients(a: Nutrients, b: Nutrients): CompareRow[] {
  return nutrientKeys.map((key) => {
    const x = a[key] ?? 0;
    const y = b[key] ?? 0;
    const diff = Math.abs(x - y);
    const same = diff < 0.05 || diff / Math.max(x, y) < 0.05;
    return { key, a: x, b: y, more: same ? "same" : x > y ? "a" : "b" };
  });
}

// ---------- O que a app recebe ----------

export type ProductReadingView = {
  id: string;
  createdAt: string;
  kind: ProductKind;
  name: string;
  brand: string | null;
  barcode: string | null;
  /** Nome na tabela de composição (frescos) ou quantidade da embalagem (embalados). */
  detail: string | null;
  isDrink: boolean;
  source: NutritionSource;
  /** Código do alimento na tabela (frescos), para poder trocar. */
  foodCode: string | null;
  per100: Nutrients;
  lights: Record<TrafficKey, TrafficColor>;
  ingredients: string | null;
  allergens: Allergen[];
  additives: ProductAdditive[];
  /** Nutri-Score do Open Food Facts quando existe (a–e). */
  nutriScore: string | null;
  /** A app calcula os dias que faltam com a data do telemóvel (expiryStatus). */
  expiry: Expiry | null;
  advice: ProductAdvice[];
  hasPhoto: boolean;
  usedHealthData: boolean;
};

export type ProductReadingSummary = {
  id: string;
  createdAt: string;
  kind: ProductKind;
  name: string;
  brand: string | null;
  energyKcal: number;
  hasPhoto: boolean;
};

export type Supermarket = { id: string; name: string };

export type InterestItem = {
  id: string;
  name: string;
  /** Preço em cêntimos, na moeda indicada (a do país da pessoa quando criou). */
  priceMinor: number | null;
  currency: string | null;
  supermarket: Supermarket | null;
  hasPhoto: boolean;
  /** Leitura de onde veio (opcional). */
  readingId: string | null;
  createdAt: string;
};

export type ShoppingItem = {
  id: string;
  text: string;
  done: boolean;
  /** Quando veio da lista de interesses: mostra preço e supermercado. */
  interest: InterestItem | null;
  createdAt: string;
};

export const isAllergenList = (v: unknown): v is Allergen[] => Array.isArray(v) && v.every((x) => (allergens as readonly string[]).includes(x));
