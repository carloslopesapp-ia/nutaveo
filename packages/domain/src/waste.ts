/**
 * Módulo 7: desperdício alimentar (regras e dados sem texto; os textos estão em @nutaveo/i18n/waste).
 *
 * Analogia: duas gavetas. Na primeira estão os "artigos de aproveitamento" (o que ia para o lixo e vira comida).
 * Na segunda, a pessoa mostra o frigorífico e a despensa por foto e a app propõe 1, 2 ou 3 receitas com o que já tem.
 *
 * Os nutrientes dos artigos são contas feitas com as tabelas oficiais (como nas receitas).
 * Onde a tabela tem a parte que se deita fora (ex.: casca de batata), a app compara os dois lados por 100 g,
 * e só diz "mais X na casca" quando os números das tabelas o mostram.
 *
 * Linguagem informativa: nunca doses, diagnósticos ou prescrições. Segurança alimentar (prazos, conservação) em cada artigo.
 */
import type { Allergen } from "./index";
import type { HazardSlug } from "./hazards";
import type { Nutrients } from "./plates";
import type { Difficulty, IngredientKey, RecipeDef, RecipeLine, RecipeView } from "./recipes";
import type { FoodTableSource } from "./supermarket";

// ---------- Artigos "aproveitar em vez de deitar fora" ----------

export const wasteCategories = ["peels", "leaves", "seeds", "bread", "ripe", "leftovers"] as const;
export type WasteCategory = (typeof wasteCategories)[number];
export const isWasteCategory = (v: string): v is WasteCategory => (wasteCategories as readonly string[]).includes(v);

/** Onde se guarda o resultado e por quanto tempo (keepDays). */
export const keepPlaces = ["fridge", "airtight", "freezer"] as const;
export type KeepPlace = (typeof keepPlaces)[number];

type FoodRef = Partial<Record<FoodTableSource, string>>;

export type WasteArticleDef = {
  slug: string;
  category: WasteCategory;
  prepMin: number;
  cookMin: number;
  servings: number;
  difficulty: Difficulty;
  /** Dias que dura bem guardado (conservação). */
  keepDays: number;
  keepPlace: KeepPlace;
  /** O que a pessoa normalmente deita fora (fica em destaque no artigo). Tem de estar nos ingredientes. */
  scrap: IngredientKey;
  /** Alimentos da despensa de onde sai esta parte (para sugerir o artigo a quem os tem). */
  parents: IngredientKey[];
  ingredients: RecipeLine[];
  /** Linha da tabela da parte que se deita fora e do alimento "normal", para comparar por 100 g. */
  compare?: { scrap: FoodRef; whole: FoodRef };
  extraHazards?: HazardSlug[];
  /** Receitas da Nutaveo (slugs) onde o alimento é usado. */
  relatedRecipes?: string[];
};

const L = (key: IngredientKey, grams: number, extra: Partial<Omit<RecipeLine, "key" | "grams">> = {}): RecipeLine => ({ key, grams, ...extra });

export const wasteArticles: WasteArticleDef[] = [
  {
    slug: "cascas-batata-crocantes",
    category: "peels",
    prepMin: 10, cookMin: 15, servings: 2, difficulty: "easy", keepDays: 2, keepPlace: "airtight",
    scrap: "potato_skin", parents: ["potato"],
    ingredients: [L("potato_skin", 150), L("olive_oil", 15, { qty: { n: 1, unit: "tbsp" } }), L("salt", 1.5), L("black_pepper", 0.5)],
    compare: { scrap: { usda: "170034" }, whole: { usda: "170033" } },
    extraHazards: ["temperaturas"],
    relatedRecipes: ["caldo-verde", "shepherds-pie"],
  },
  {
    slug: "cha-casca-laranja",
    category: "peels",
    prepMin: 5, cookMin: 10, servings: 2, difficulty: "easy", keepDays: 2, keepPlace: "fridge",
    scrap: "orange_peel", parents: ["orange"],
    ingredients: [L("orange_peel", 20, { share: 0.1 }), L("water", 500)],
    compare: { scrap: { usda: "169103" }, whole: { usda: "169097" } },
    extraHazards: ["pesticidas"],
    relatedRecipes: ["cha-gelado-hortela", "cha-gengibre-limao"],
  },
  {
    slug: "casca-limao-seca",
    category: "peels",
    prepMin: 10, cookMin: 120, servings: 5, difficulty: "easy", keepDays: 30, keepPlace: "airtight",
    scrap: "lemon_peel", parents: ["lemon"],
    ingredients: [L("lemon_peel", 10)],
    compare: { scrap: { usda: "167749" }, whole: { usda: "167746" } },
    extraHazards: ["pesticidas", "bolores"],
    relatedRecipes: ["cha-gengibre-limao", "agua-pepino-hortela"],
  },
  {
    slug: "folhas-beterraba-salteadas",
    category: "leaves",
    prepMin: 5, cookMin: 8, servings: 2, difficulty: "easy", keepDays: 3, keepPlace: "fridge",
    scrap: "beet_greens", parents: ["beetroot"],
    ingredients: [L("beet_greens", 200), L("garlic", 5, { qty: { n: 1, unit: "clove" } }), L("olive_oil", 15, { qty: { n: 1, unit: "tbsp" } }), L("salt", 1.5)],
    compare: { scrap: { usda: "170375" }, whole: { usda: "169145" } },
    extraHazards: ["pesticidas"],
    relatedRecipes: ["grao-espinafres", "omelete-espinafres"],
  },
  {
    slug: "sopa-folhas-rabanete",
    category: "leaves",
    prepMin: 10, cookMin: 20, servings: 2, difficulty: "easy", keepDays: 3, keepPlace: "fridge",
    scrap: "radish_leaves", parents: ["radish"],
    ingredients: [L("radish_leaves", 100), L("potato", 200), L("onion", 60, { qty: { n: 1, unit: "un" } }), L("olive_oil", 10, { qty: { n: 1, unit: "tbsp" } }), L("salt", 2), L("water", 600)],
    compare: { scrap: { cofid: "13-332" }, whole: { cofid: "13-656" } },
    extraHazards: ["pesticidas"],
    relatedRecipes: ["caldo-verde", "sopa-abobora"],
  },
  {
    slug: "sementes-abobora-torradas",
    category: "seeds",
    prepMin: 15, cookMin: 20, servings: 2, difficulty: "easy", keepDays: 7, keepPlace: "airtight",
    scrap: "pumpkin_seeds", parents: ["pumpkin"],
    ingredients: [L("pumpkin_seeds", 50), L("olive_oil", 5, { qty: { n: 1, unit: "tsp" } }), L("salt", 1)],
    extraHazards: ["temperaturas"],
    relatedRecipes: ["sopa-abobora"],
  },
  {
    slug: "croutons-pao-duro",
    category: "bread",
    prepMin: 5, cookMin: 12, servings: 4, difficulty: "easy", keepDays: 5, keepPlace: "airtight",
    scrap: "bread", parents: ["bread"],
    ingredients: [L("bread", 150), L("olive_oil", 20, { qty: { n: 1.5, unit: "tbsp" } }), L("garlic", 5, { qty: { n: 1, unit: "clove" } }), L("salt", 1)],
    extraHazards: ["bolores"],
    relatedRecipes: ["gazpacho", "sopa-abobora"],
  },
  {
    slug: "rabanadas-pao-duro",
    category: "bread",
    prepMin: 10, cookMin: 10, servings: 2, difficulty: "easy", keepDays: 2, keepPlace: "fridge",
    scrap: "bread", parents: ["bread"],
    ingredients: [L("bread", 200), L("eggs", 120, { qty: { n: 2, unit: "un" } }), L("milk", 150), L("butter", 10)],
    extraHazards: ["salmonela", "bolores"],
  },
  {
    slug: "bolachas-banana-aveia",
    category: "ripe",
    prepMin: 10, cookMin: 15, servings: 4, difficulty: "easy", keepDays: 3, keepPlace: "airtight",
    scrap: "banana", parents: ["banana"],
    ingredients: [L("banana", 200, { qty: { n: 2, unit: "un" } }), L("oats", 100)],
    relatedRecipes: ["panquecas-banana-aveia", "batido-frutos-vermelhos"],
  },
  {
    slug: "molho-tomates-moles",
    category: "ripe",
    prepMin: 10, cookMin: 30, servings: 4, difficulty: "easy", keepDays: 4, keepPlace: "fridge",
    scrap: "tomato", parents: ["tomato"],
    ingredients: [L("tomato", 600), L("onion", 80, { qty: { n: 1, unit: "un" } }), L("garlic", 5, { qty: { n: 1, unit: "clove" } }), L("olive_oil", 25, { qty: { n: 2, unit: "tbsp" } }), L("salt", 3)],
    extraHazards: ["bolores"],
    relatedRecipes: ["molho-tomate", "gazpacho"],
  },
  {
    slug: "bolinhos-arroz-sobras",
    category: "leftovers",
    prepMin: 10, cookMin: 12, servings: 3, difficulty: "easy", keepDays: 1, keepPlace: "fridge",
    scrap: "rice_cooked", parents: ["rice_cooked", "rice"],
    ingredients: [L("rice_cooked", 300), L("eggs", 120, { qty: { n: 2, unit: "un" } }), L("onion", 40), L("olive_oil", 15, { qty: { n: 1, unit: "tbsp" } }), L("salt", 1), L("black_pepper", 0.3)],
    extraHazards: ["bacillus-cereus", "temperaturas"],
    relatedRecipes: ["arroz-feijao"],
  },
];

export const wasteArticleBySlug = (slug: string): WasteArticleDef | undefined => wasteArticles.find((a) => a.slug === slug);

/** Um artigo tem a mesma forma de uma receita: assim as contas, os alergénios e os avisos são os mesmos. */
export const asRecipeDef = (a: WasteArticleDef): RecipeDef => ({
  slug: a.slug,
  categories: [],
  prepMin: a.prepMin,
  cookMin: a.cookMin,
  servings: a.servings,
  difficulty: a.difficulty,
  priceEur: [0, 0],
  ingredients: a.ingredients,
  extraHazards: a.extraHazards,
});

/** Nutrientes em que faz sentido dizer "mais na parte que se deita fora". */
export const compareHighlightKeys = ["proteinG", "fiberG", "calciumMg", "ironMg", "potassiumMg", "magnesiumMg"] as const;
export type CompareKey = (typeof compareHighlightKeys)[number];

/** Uma parte tem "mais" quando as duas tabelas têm o valor (>0) e a parte é pelo menos 20% maior. */
export function higherInScrap(scrap: Partial<Record<string, number | null>>, whole: Partial<Record<string, number | null>>): CompareKey[] {
  return compareHighlightKeys.filter((k) => {
    const a = scrap[k];
    const b = whole[k];
    return typeof a === "number" && typeof b === "number" && a > 0 && b > 0 && a >= b * 1.2;
  });
}

export type WasteCompare = {
  scrap: { source: FoodTableSource; name: string; per100g: Partial<Record<string, number | null>> };
  whole: { source: FoodTableSource; name: string; per100g: Partial<Record<string, number | null>> };
  /** Nutrientes em que a parte que se deita fora tem mais, segundo as tabelas. */
  higher: CompareKey[];
};

export type WasteArticleSummary = {
  slug: string;
  category: WasteCategory;
  prepMin: number;
  cookMin: number;
  difficulty: Difficulty;
  keepDays: number;
  keepPlace: KeepPlace;
  energyKcal: number;
  allergens: Allergen[];
  conflicts: Allergen[];
  dietConflict: boolean;
};

/** Um artigo completo: tudo o que uma receita tem (ingredientes, nutrientes, avisos) mais a comparação e a conservação. */
export type WasteArticleView = RecipeView & {
  category: WasteCategory;
  keepDays: number;
  keepPlace: KeepPlace;
  scrap: IngredientKey;
  compare: WasteCompare | null;
  relatedRecipes: string[];
};

// ---------- A despensa por foto ----------

export const pantryAreas = ["fridge", "pantry"] as const;
export type PantryArea = (typeof pantryAreas)[number];
export const isPantryArea = (v: string): v is PantryArea => (pantryAreas as readonly string[]).includes(v);

export const WASTE_LIMITS = {
  /** Fotos de uma só leitura (ex.: frigorífico, congelador, despensa, bancada). */
  maxPhotosPerScan: 4,
  maxItems: 60,
  maxNameLength: 60,
  maxQtyLength: 40,
  /** Assinantes: travão contra abusos (a leitura de fotos custa ~0,02 € cada). */
  dailyScansForSubscribers: 10,
  /** Pedidos de receitas por dia (qualquer pessoa). */
  dailyRecipeRuns: 20,
  recipeCounts: [1, 2, 3],
  maxRecipeMissing: 3,
  /** Histórico guardado por pessoa. */
  maxScans: 10,
} as const;

export type PantryItem = {
  id: string;
  name: string;
  /** Alimento conhecido da Nutaveo (para ligar às receitas e às tabelas), se houver. */
  key: IngredientKey | null;
  area: PantryArea;
  /** Aproximação em texto livre ("3", "meio pacote"). */
  qty: string | null;
  /** A pessoa quer gastar primeiro (ou a IA viu algo a passar de prazo). */
  useSoon: boolean;
};

export type WasteRecipeIngredient = {
  name: string;
  key: IngredientKey | null;
  grams: number | null;
  qty: string | null;
  /** Já tens em casa (na lista) ou falta comprar. */
  have: boolean;
  allergens: Allergen[];
};

export type WasteRecipe = {
  title: string;
  description: string;
  prepMin: number;
  cookMin: number;
  servings: number;
  /** Nomes (da lista) a gastar primeiro. */
  usesFirst: string[];
  ingredients: WasteRecipeIngredient[];
  /** Passos, com temperaturas como {c:200}. */
  steps: string[];
  /** Cuidado de segurança alimentar, se houver. */
  safety: string | null;
  /** Por porção, só com os ingredientes que a Nutaveo conhece (ver partial). */
  perServing: Nutrients | null;
  /** Há ingredientes fora das tabelas: os valores são parciais. */
  partial: boolean;
  allergens: Allergen[];
  /** Alergénios da pessoa que a receita tem (só com consentimento de saúde). */
  conflicts: Allergen[];
  dietConflict: boolean;
};

export type RecipeMatch = {
  slug: string;
  have: number;
  total: number;
  missing: IngredientKey[];
};

export type ArticleMatch = { slug: string; from: IngredientKey };

export type WasteScanView = {
  id: string;
  createdAt: string;
  photos: number;
  items: PantryItem[];
  /** Receitas da Nutaveo que já dá para fazer ou quase. */
  matches: RecipeMatch[];
  /** Artigos "aproveitar" para o que está na lista. */
  articles: ArticleMatch[];
  suggestions: { count: number; createdAt: string; recipes: WasteRecipe[] } | null;
};

export type WasteScanSummary = { id: string; createdAt: string; items: number; recipes: number };

/** Alimentos básicos que se assumem em casa (não contam como "falta"). */
export const pantryStaples: IngredientKey[] = ["water", "salt", "olive_oil", "vinegar", "black_pepper"];

const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
export const itemNameKey = norm;

/**
 * Receitas da Nutaveo que a pessoa já consegue fazer (ou falta 1 ou 2 ingredientes).
 * Só conta ingredientes que a IA reconheceu como alimentos da Nutaveo (item.key).
 */
export function matchRecipes(items: readonly PantryItem[], list: readonly Pick<RecipeDef, "slug" | "ingredients">[], max = 6): RecipeMatch[] {
  const have = new Set<IngredientKey>(items.flatMap((i) => (i.key ? [i.key] : [])));
  for (const s of pantryStaples) have.add(s);
  const out: RecipeMatch[] = [];
  for (const r of list) {
    const keys = [...new Set(r.ingredients.map((l) => l.key))];
    const missing = keys.filter((k) => !have.has(k));
    const owned = keys.length - missing.length;
    // Tem de usar pelo menos 2 coisas da lista da pessoa e faltar no máximo 2.
    const used = keys.filter((k) => !pantryStaples.includes(k) && have.has(k)).length;
    if (used >= 2 && missing.length <= 2) out.push({ slug: r.slug, have: owned, total: keys.length, missing });
  }
  return out.sort((a, b) => a.missing.length - b.missing.length || b.have - a.have || a.slug.localeCompare(b.slug)).slice(0, max);
}

/** Artigos de aproveitamento para o que a pessoa tem (ex.: batatas → cascas crocantes). */
export function matchArticles(items: readonly PantryItem[], list: readonly WasteArticleDef[] = wasteArticles): ArticleMatch[] {
  const have = new Set<IngredientKey>(items.flatMap((i) => (i.key ? [i.key] : [])));
  const out: ArticleMatch[] = [];
  for (const a of list) {
    const from = a.parents.find((p) => have.has(p));
    if (from) out.push({ slug: a.slug, from });
  }
  return out;
}

/** Limpa o nome de um item (espaços, tamanho). */
export const cleanItemName = (s: string): string => s.replace(/\s+/g, " ").trim().slice(0, WASTE_LIMITS.maxNameLength);
