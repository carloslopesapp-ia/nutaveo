/**
 * Módulo 5: receitas (regras e dados sem texto; os textos estão em @nutaveo/i18n/recipes).
 *
 * Analogia: um livro de receitas onde cada receita é só uma lista de compras com quantidades.
 * Os nutrientes não estão escritos no livro: a API soma os de cada ingrediente, lidos das tabelas
 * oficiais (INSA, TACO, EFSA, CoFID, USDA). Por isso o valor nutricional do prato é sempre "contas feitas",
 * e a fonte aparece em cada ingrediente.
 *
 * Linguagem informativa: nunca doses, diagnósticos ou prescrições.
 */
import type { Country, Currency } from "./markets";
import { markets } from "./markets";
import { allergens as allAllergens, type Allergen, type HealthCondition, type Profile } from "./index";
import { hazardsForPlate, MAX_RELATED_HAZARDS, type HazardSlug } from "./hazards";
import type { FoodTag, Nutrients } from "./plates";
import type { FoodTableSource, NutritionSource } from "./supermarket";

// ---------- Categorias ----------

export const recipeCategories = [
  "traditional", "vegetarian", "vegan", "budget", "quick", "kids", "low_calorie", "juices", "smoothies",
  "teas", "diabetic", "lactose_free", "gluten_free", "sugar_free", "sauces", "air_fryer", "infused_waters",
] as const;
export type RecipeCategory = (typeof recipeCategories)[number];
export const isRecipeCategory = (v: string): v is RecipeCategory => (recipeCategories as readonly string[]).includes(v);

export const difficulties = ["easy", "medium", "hard"] as const;
export type Difficulty = (typeof difficulties)[number];

/** Unidades "de cozinha" mostradas ao lado dos gramas (ex.: "2 colheres de sopa (30 g)"). */
export const recipeUnits = ["un", "tbsp", "tsp", "clove", "slice", "handful"] as const;
export type RecipeUnit = (typeof recipeUnits)[number];

export const RECIPE_LIMITS = {
  /** Máximo de ingredientes que uma receita junta à lista de compras de uma vez. */
  maxShoppingBatch: 40,
} as const;

// ---------- Ingredientes ----------

export type IngredientDef = {
  allergens: Allergen[];
  tags: FoodTag[];
  /** Líquido: mostra-se em ml (1 ml ≈ 1 g para as contas). */
  liquid?: boolean;
  /** Sem nutrientes (água). */
  zero?: true;
  /** Açúcar ou xarope juntado (não conta o açúcar natural da fruta). */
  addedSugar?: true;
  /** Código do alimento em cada tabela (por 100 g). A API usa a do país, depois CoFID e USDA. */
  foods: Partial<Record<FoodTableSource, string>>;
};

const none: Allergen[] = [];

/**
 * Os ingredientes do lote inicial. Um ingrediente = um alimento "cru" ou "cozido" claro,
 * porque as tabelas medem de forma diferente (ex.: o grão-de-bico está sempre cozido e escorrido).
 */
export const ingredients = {
  water: { allergens: none, tags: [], liquid: true, zero: true, foods: {} },
  salt: { allergens: none, tags: [], foods: { cofid: "17-367", usda: "173468", insa: "972", efsa: "ES-A042R" } },
  olive_oil: { allergens: none, tags: [], liquid: true, foods: { cofid: "17-038", usda: "171413", insa: "395", taco: "260", efsa: "ES-A036Q" } },
  onion: { allergens: none, tags: ["vegetable"], foods: { cofid: "13-499", usda: "170000", insa: "597", taco: "107", efsa: "ES-A00HC" } },
  garlic: { allergens: none, tags: ["vegetable"], foods: { cofid: "13-244", usda: "169230", taco: "82", efsa: "ES-A00GZ" } },
  potato: { allergens: none, tags: ["vegetable"], foods: { cofid: "13-489", usda: "170026", insa: "585", taco: "92" } },
  kale: { allergens: none, tags: ["vegetable"], foods: { cofid: "13-234", usda: "168421", insa: "558", taco: "115", efsa: "ES-A00GM" } },
  chorizo: { allergens: none, tags: ["processed_meat"], foods: { cofid: "19-516", usda: "173859", insa: "341", taco: "421" } },
  tomato: { allergens: none, tags: ["vegetable", "fruit"], foods: { cofid: "13-517", usda: "170457", insa: "615", taco: "157", efsa: "ES-A0DMX" } },
  canned_tomato: { allergens: none, tags: ["vegetable"], foods: { cofid: "13-530", usda: "170051", insa: "616", taco: "160" } },
  cucumber: { allergens: none, tags: ["vegetable"], foods: { cofid: "13-523", usda: "168409", insa: "611", taco: "142", efsa: "ES-A00JM" } },
  pepper: { allergens: none, tags: ["vegetable"], foods: { cofid: "13-524", usda: "170427", insa: "612", taco: "144", efsa: "ES-A00JA" } },
  vinegar: { allergens: none, tags: [], liquid: true, foods: { cofid: "17-339", usda: "172240", insa: "314" } },
  rice: { allergens: none, tags: [], foods: { cofid: "11-857", usda: "169756", insa: "402", taco: "4" } },
  black_beans: { allergens: none, tags: ["legume"], foods: { cofid: "13-660", usda: "173735", insa: "240001", taco: "567" } },
  white_beans: { allergens: none, tags: ["legume"], foods: { cofid: "13-666", usda: "173790", insa: "532" } },
  chickpeas: { allergens: none, tags: ["legume"], foods: { cofid: "13-662", usda: "173757", insa: "536" } },
  beef_mince: { allergens: none, tags: ["meat"], foods: { cofid: "18-469", usda: "174030", taco: "327" } },
  carrot: { allergens: none, tags: ["vegetable"], foods: { cofid: "13-496", usda: "170393", insa: "600", taco: "110", efsa: "ES-A00QH" } },
  celery: { allergens: ["celery"], tags: ["vegetable"], foods: { cofid: "13-636", usda: "169988", insa: "959", taco: "76" } },
  peas: { allergens: none, tags: ["vegetable", "legume"], foods: { cofid: "13-527", usda: "170016", insa: "573" } },
  milk: { allergens: ["milk"], tags: ["dairy"], liquid: true, foods: { cofid: "12-596", usda: "171265" } },
  butter: { allergens: ["milk"], tags: ["dairy"], foods: { cofid: "17-685", usda: "173410", insa: "385", taco: "261" } },
  yoghurt: { allergens: ["milk"], tags: ["dairy"], foods: { cofid: "12-379", usda: "170886", taco: "448" } },
  eggs: { allergens: ["eggs"], tags: ["egg"], foods: { cofid: "12-937", usda: "171287", insa: "83", taco: "489" } },
  chicken_breast: { allergens: none, tags: ["meat"], foods: { cofid: "18-290", usda: "2646170", insa: "11", taco: "409" } },
  salmon: { allergens: ["fish"], tags: ["fish"], foods: { cofid: "16-356", usda: "175167", insa: "876", taco: "316" } },
  tuna: { allergens: ["fish"], tags: ["fish"], foods: { cofid: "16-416", usda: "173709" } },
  pasta: { allergens: ["gluten"], tags: [], foods: { cofid: "11-716", usda: "169736", insa: "417", taco: "40" } },
  oats: { allergens: ["gluten"], tags: ["whole_grain"], foods: { cofid: "11-788", usda: "173904", insa: "444", taco: "7" } },
  tahini: { allergens: ["sesame"], tags: [], foods: { cofid: "14-847", usda: "170189", insa: "2120000008" } },
  spinach: { allergens: none, tags: ["vegetable"], foods: { cofid: "13-521", usda: "168462", insa: "608", taco: "119", efsa: "ES-A00MJ" } },
  broccoli: { allergens: none, tags: ["vegetable"], foods: { cofid: "13-502", usda: "170379", insa: "550", taco: "101", efsa: "ES-A00FN" } },
  courgette: { allergens: none, tags: ["vegetable"], foods: { cofid: "13-627", usda: "169291", insa: "621", taco: "71", efsa: "ES-A00JR" } },
  pumpkin: { allergens: none, tags: ["vegetable"], foods: { cofid: "13-326", usda: "168448", insa: "579", taco: "65", efsa: "ES-A00KH" } },
  sweet_potato: { allergens: none, tags: ["vegetable"], foods: { cofid: "13-463", usda: "168482", insa: "593", taco: "89", efsa: "ES-A010C" } },
  banana: { allergens: none, tags: ["fruit"], foods: { cofid: "14-318", usda: "173944", insa: "636", taco: "182", efsa: "ES-A01LC" } },
  apple: { allergens: none, tags: ["fruit"], foods: { cofid: "14-319", usda: "171688", insa: "40200010", taco: "222", efsa: "ES-A01DJ" } },
  strawberries: { allergens: none, tags: ["fruit"], foods: { cofid: "14-324", usda: "167762", insa: "676", taco: "239", efsa: "ES-A01EA" } },
  blueberries: { allergens: none, tags: ["fruit"], foods: { cofid: "14-325", usda: "171711" } },
  lemon_juice: { allergens: none, tags: ["fruit"], liquid: true, foods: { cofid: "14-277", usda: "167747", insa: "744", taco: "218", efsa: "ES-A03AH" } },
  lemon: { allergens: none, tags: ["fruit"], foods: { cofid: "14-130", usda: "167746", insa: "661" } },
  ginger: { allergens: none, tags: ["vegetable"], foods: { cofid: "13-890", usda: "169231", insa: "1204" } },
  mint: { allergens: none, tags: ["vegetable"], foods: { usda: "173475", insa: "1900000031" } },
  tea: { allergens: none, tags: [], liquid: true, foods: { cofid: "17-165", usda: "171917", insa: "963", taco: "477" } },
  // Módulo 7 (desperdício): partes que costumam ir para o lixo e alimentos de aproveitamento.
  potato_skin: { allergens: none, tags: ["vegetable"], foods: { usda: "170034" } },
  orange: { allergens: none, tags: ["fruit"], foods: { cofid: "14-327", usda: "169097" } },
  orange_peel: { allergens: none, tags: ["fruit"], foods: { usda: "169103" } },
  lemon_peel: { allergens: none, tags: ["fruit"], foods: { usda: "167749" } },
  beetroot: { allergens: none, tags: ["vegetable"], foods: { usda: "169145" } },
  beet_greens: { allergens: none, tags: ["vegetable"], foods: { usda: "170375" } },
  radish: { allergens: none, tags: ["vegetable"], foods: { cofid: "13-656", usda: "169276" } },
  radish_leaves: { allergens: none, tags: ["vegetable"], foods: { insa: "1900000027", cofid: "13-332" } },
  pumpkin_seeds: { allergens: none, tags: [], foods: { cofid: "14-842", efsa: "ES-A015X", usda: "170188" } },
  bread: { allergens: ["gluten"], tags: [], foods: { insa: "429", taco: "53", cofid: "11-1145", usda: "172686" } },
  rice_cooked: { allergens: none, tags: [], foods: { insa: "403", taco: "3", cofid: "11-862", usda: "168878" } },
  black_pepper: { allergens: none, tags: [], foods: { usda: "170931" } },
} satisfies Record<string, IngredientDef>;
export type IngredientKey = keyof typeof ingredients;
export const ingredientKeys = Object.keys(ingredients) as IngredientKey[];
export const ingredientDef = (key: IngredientKey): IngredientDef => ingredients[key];

// ---------- Receitas ----------

export type RecipeLine = {
  key: IngredientKey;
  /** Gramas (ou ml) para as contas. */
  grams: number;
  /** Medida de cozinha a mostrar, se houver (ex.: 2 colheres de sopa). */
  qty?: { n: number; unit: RecipeUnit };
  /** Só uma parte vai para a bebida (infusões, chás): 0.1 = 10% dos nutrientes. */
  share?: number;
};

export type RecipeDef = {
  slug: string;
  categories: RecipeCategory[];
  prepMin: number;
  cookMin: number;
  servings: number;
  difficulty: Difficulty;
  /** Custo aproximado da receita inteira em euros (Portugal). Ver recipePrice. */
  priceEur: [number, number];
  ingredients: RecipeLine[];
  /** Fichas de perigos a juntar às que vêm dos ingredientes (ex.: temperaturas). */
  extraHazards?: HazardSlug[];
};

const L = (key: IngredientKey, grams: number, extra: Partial<Omit<RecipeLine, "key" | "grams">> = {}): RecipeLine => ({ key, grams, ...extra });

export const recipes: RecipeDef[] = [
  {
    slug: "caldo-verde",
    categories: ["traditional", "budget", "gluten_free", "lactose_free"],
    prepMin: 15, cookMin: 30, servings: 4, difficulty: "easy", priceEur: [3, 5],
    ingredients: [L("potato", 400), L("kale", 150), L("onion", 80, { qty: { n: 1, unit: "un" } }), L("garlic", 5, { qty: { n: 1, unit: "clove" } }), L("olive_oil", 30, { qty: { n: 2, unit: "tbsp" } }), L("chorizo", 60), L("salt", 3), L("water", 1000)],
  },
  {
    slug: "gazpacho",
    categories: ["traditional", "vegan", "quick", "low_calorie", "gluten_free", "lactose_free", "sugar_free", "diabetic"],
    prepMin: 15, cookMin: 0, servings: 4, difficulty: "easy", priceEur: [3, 5],
    ingredients: [L("tomato", 800), L("cucumber", 150), L("pepper", 100, { qty: { n: 1, unit: "un" } }), L("garlic", 5, { qty: { n: 1, unit: "clove" } }), L("olive_oil", 40, { qty: { n: 3, unit: "tbsp" } }), L("vinegar", 15, { qty: { n: 1, unit: "tbsp" } }), L("salt", 3)],
  },
  {
    slug: "arroz-feijao",
    categories: ["traditional", "vegan", "budget", "gluten_free", "lactose_free"],
    prepMin: 10, cookMin: 30, servings: 4, difficulty: "easy", priceEur: [2, 3],
    ingredients: [L("rice", 200), L("black_beans", 300), L("onion", 80, { qty: { n: 1, unit: "un" } }), L("garlic", 10, { qty: { n: 2, unit: "clove" } }), L("olive_oil", 20, { qty: { n: 1.5, unit: "tbsp" } }), L("salt", 3), L("water", 400)],
  },
  {
    slug: "shepherds-pie",
    categories: ["traditional"],
    prepMin: 25, cookMin: 45, servings: 4, difficulty: "medium", priceEur: [6, 9],
    ingredients: [L("beef_mince", 400), L("onion", 100, { qty: { n: 1, unit: "un" } }), L("carrot", 120, { qty: { n: 1, unit: "un" } }), L("canned_tomato", 200), L("peas", 100), L("potato", 700), L("milk", 100), L("butter", 20), L("olive_oil", 10, { qty: { n: 1, unit: "tbsp" } }), L("salt", 3)],
    extraHazards: ["temperaturas"],
  },
  {
    slug: "chicken-noodle-soup",
    categories: ["traditional", "kids"],
    prepMin: 15, cookMin: 30, servings: 4, difficulty: "easy", priceEur: [4, 6],
    ingredients: [L("chicken_breast", 300), L("carrot", 150, { qty: { n: 2, unit: "un" } }), L("celery", 100), L("onion", 80, { qty: { n: 1, unit: "un" } }), L("pasta", 80), L("olive_oil", 15, { qty: { n: 1, unit: "tbsp" } }), L("salt", 3), L("water", 1200)],
    extraHazards: ["temperaturas"],
  },
  {
    slug: "omelete-espinafres",
    categories: ["vegetarian", "quick", "diabetic", "gluten_free", "lactose_free", "sugar_free"],
    prepMin: 5, cookMin: 8, servings: 2, difficulty: "easy", priceEur: [1, 2],
    ingredients: [L("eggs", 240, { qty: { n: 4, unit: "un" } }), L("spinach", 100, { qty: { n: 2, unit: "handful" } }), L("onion", 40), L("olive_oil", 10, { qty: { n: 1, unit: "tbsp" } }), L("salt", 1)],
  },
  {
    slug: "grao-espinafres",
    categories: ["vegan", "budget", "diabetic", "gluten_free", "lactose_free", "sugar_free"],
    prepMin: 10, cookMin: 25, servings: 4, difficulty: "easy", priceEur: [2, 4],
    ingredients: [L("chickpeas", 400), L("spinach", 300), L("onion", 100, { qty: { n: 1, unit: "un" } }), L("garlic", 10, { qty: { n: 2, unit: "clove" } }), L("canned_tomato", 200), L("olive_oil", 30, { qty: { n: 2, unit: "tbsp" } }), L("salt", 3)],
  },
  {
    slug: "hummus",
    categories: ["vegan", "sauces", "quick", "gluten_free", "lactose_free", "sugar_free"],
    prepMin: 10, cookMin: 0, servings: 6, difficulty: "easy", priceEur: [2, 3],
    ingredients: [L("chickpeas", 240), L("tahini", 50, { qty: { n: 2, unit: "tbsp" } }), L("lemon_juice", 30, { qty: { n: 2, unit: "tbsp" } }), L("garlic", 5, { qty: { n: 1, unit: "clove" } }), L("olive_oil", 20, { qty: { n: 1.5, unit: "tbsp" } }), L("water", 40), L("salt", 2)],
  },
  {
    slug: "sopa-abobora",
    categories: ["vegan", "budget", "low_calorie", "kids", "gluten_free", "lactose_free", "sugar_free"],
    prepMin: 15, cookMin: 25, servings: 4, difficulty: "easy", priceEur: [2, 3],
    ingredients: [L("pumpkin", 600), L("carrot", 150, { qty: { n: 2, unit: "un" } }), L("onion", 100, { qty: { n: 1, unit: "un" } }), L("potato", 150), L("olive_oil", 20, { qty: { n: 1.5, unit: "tbsp" } }), L("salt", 3), L("water", 800)],
  },
  {
    slug: "salada-atum-feijao",
    categories: ["quick", "budget", "diabetic", "gluten_free", "lactose_free", "sugar_free"],
    prepMin: 10, cookMin: 0, servings: 2, difficulty: "easy", priceEur: [2, 4],
    ingredients: [L("tuna", 160), L("white_beans", 240), L("tomato", 150, { qty: { n: 1, unit: "un" } }), L("onion", 50), L("olive_oil", 15, { qty: { n: 1, unit: "tbsp" } }), L("lemon_juice", 15, { qty: { n: 1, unit: "tbsp" } }), L("salt", 1)],
  },
  {
    slug: "panquecas-banana-aveia",
    categories: ["kids", "vegetarian", "quick", "lactose_free", "sugar_free"],
    prepMin: 5, cookMin: 10, servings: 2, difficulty: "easy", priceEur: [1, 2],
    ingredients: [L("banana", 200, { qty: { n: 2, unit: "un" } }), L("oats", 80), L("eggs", 120, { qty: { n: 2, unit: "un" } }), L("olive_oil", 5, { qty: { n: 1, unit: "tsp" } })],
  },
  {
    slug: "sumo-verde",
    categories: ["juices", "vegan", "quick", "low_calorie", "gluten_free", "lactose_free", "sugar_free"],
    prepMin: 10, cookMin: 0, servings: 2, difficulty: "easy", priceEur: [2, 3],
    ingredients: [L("cucumber", 300), L("apple", 200, { qty: { n: 1, unit: "un" } }), L("celery", 100), L("spinach", 60, { qty: { n: 1, unit: "handful" } }), L("lemon_juice", 30, { qty: { n: 2, unit: "tbsp" } }), L("ginger", 10), L("water", 100)],
  },
  {
    slug: "batido-frutos-vermelhos",
    categories: ["smoothies", "vegetarian", "quick", "gluten_free", "sugar_free"],
    prepMin: 5, cookMin: 0, servings: 2, difficulty: "easy", priceEur: [2, 4],
    ingredients: [L("strawberries", 200), L("blueberries", 100), L("yoghurt", 250), L("water", 100)],
  },
  {
    slug: "cha-gengibre-limao",
    categories: ["teas", "vegan", "quick", "low_calorie", "gluten_free", "lactose_free", "sugar_free"],
    prepMin: 5, cookMin: 10, servings: 2, difficulty: "easy", priceEur: [0.5, 1],
    ingredients: [L("ginger", 20, { share: 0.1 }), L("lemon_juice", 20, { qty: { n: 1, unit: "tbsp" } }), L("water", 500)],
  },
  {
    slug: "cha-gelado-hortela",
    categories: ["teas", "vegan", "low_calorie", "gluten_free", "lactose_free", "sugar_free"],
    prepMin: 10, cookMin: 5, servings: 4, difficulty: "easy", priceEur: [1, 2],
    ingredients: [L("tea", 500), L("mint", 15, { share: 0.1 }), L("lemon_juice", 40, { qty: { n: 3, unit: "tbsp" } }), L("water", 500)],
  },
  {
    slug: "salmao-legumes",
    categories: ["diabetic", "gluten_free", "lactose_free", "sugar_free"],
    prepMin: 10, cookMin: 20, servings: 2, difficulty: "medium", priceEur: [7, 10],
    ingredients: [L("salmon", 300), L("broccoli", 250), L("courgette", 200, { qty: { n: 1, unit: "un" } }), L("olive_oil", 20, { qty: { n: 1.5, unit: "tbsp" } }), L("lemon_juice", 15, { qty: { n: 1, unit: "tbsp" } }), L("garlic", 5, { qty: { n: 1, unit: "clove" } }), L("salt", 2)],
    extraHazards: ["parasitas"],
  },
  {
    slug: "molho-tomate",
    categories: ["sauces", "vegan", "budget", "kids", "gluten_free", "lactose_free", "sugar_free"],
    prepMin: 10, cookMin: 30, servings: 4, difficulty: "easy", priceEur: [1, 2],
    ingredients: [L("canned_tomato", 600), L("onion", 80, { qty: { n: 1, unit: "un" } }), L("garlic", 10, { qty: { n: 2, unit: "clove" } }), L("olive_oil", 25, { qty: { n: 2, unit: "tbsp" } }), L("salt", 3)],
  },
  {
    slug: "batata-doce-air-fryer",
    categories: ["air_fryer", "vegan", "budget", "kids", "gluten_free", "lactose_free", "sugar_free"],
    prepMin: 10, cookMin: 20, servings: 3, difficulty: "easy", priceEur: [1, 2],
    ingredients: [L("sweet_potato", 500), L("olive_oil", 10, { qty: { n: 1, unit: "tbsp" } }), L("salt", 2)],
  },
  {
    slug: "frango-air-fryer",
    categories: ["air_fryer", "diabetic", "quick", "gluten_free", "lactose_free", "sugar_free"],
    prepMin: 10, cookMin: 20, servings: 2, difficulty: "easy", priceEur: [4, 6],
    ingredients: [L("chicken_breast", 350), L("broccoli", 200), L("olive_oil", 10, { qty: { n: 1, unit: "tbsp" } }), L("lemon_juice", 15, { qty: { n: 1, unit: "tbsp" } }), L("garlic", 5, { qty: { n: 1, unit: "clove" } }), L("salt", 2)],
    extraHazards: ["temperaturas", "contaminacao-cruzada"],
  },
  {
    slug: "agua-pepino-hortela",
    categories: ["infused_waters", "vegan", "low_calorie", "gluten_free", "lactose_free", "sugar_free"],
    prepMin: 10, cookMin: 0, servings: 4, difficulty: "easy", priceEur: [1, 2],
    ingredients: [L("cucumber", 150, { share: 0.1 }), L("mint", 10, { share: 0.1 }), L("lemon", 60, { qty: { n: 3, unit: "slice" }, share: 0.1 }), L("water", 1500)],
  },
];

export const recipeBySlug = (slug: string): RecipeDef | undefined => recipes.find((r) => r.slug === slug);

// ---------- Contas simples ----------

/** Alergénios de uma receita (da união dos ingredientes), pela ordem dos 14 da UE. */
export function recipeAllergens(r: RecipeDef): Allergen[] {
  const found = new Set<Allergen>();
  for (const l of r.ingredients) for (const a of ingredientDef(l.key).allergens) found.add(a);
  return allAllergens.filter((a) => found.has(a));
}

export function recipeTags(r: RecipeDef): FoodTag[] {
  return [...new Set(r.ingredients.flatMap((l) => ingredientDef(l.key).tags))];
}

/** Fichas de perigos para a receita (até 4): as dos ingredientes e as extra da receita. */
export function recipeHazards(r: RecipeDef): HazardSlug[] {
  const fromFoods = hazardsForPlate(r.ingredients.map((l) => ingredientDef(l.key).tags));
  return [...new Set([...(r.extraHazards ?? []), ...fromFoods])].slice(0, MAX_RELATED_HAZARDS);
}

/** Marcas que uma dieta não aceita (mesma regra do Módulo 3). */
const notAllowed: Record<NonNullable<Profile["diet"]>, FoodTag[]> = {
  omnivore: [],
  pescatarian: ["meat", "processed_meat"],
  vegetarian: ["meat", "processed_meat", "fish", "seafood"],
  vegan: ["meat", "processed_meat", "fish", "seafood", "dairy", "egg"],
};
export const dietConflict = (diet: Profile["diet"], r: RecipeDef): boolean =>
  diet !== null && recipeTags(r).some((t) => notAllowed[diet].includes(t));

/** Alergénios da pessoa que a receita contém (alergias, celíaca → glúten, intolerância à lactose → leite). */
export function allergenConflicts(r: RecipeDef, health: { conditions: HealthCondition[]; allergies: Allergen[] } | null): Allergen[] {
  if (!health) return [];
  const mine = new Set<Allergen>(health.allergies);
  if (health.conditions.includes("celiac_disease")) mine.add("gluten");
  if (health.conditions.includes("lactose_intolerance")) mine.add("milk");
  return recipeAllergens(r).filter((a) => mine.has(a));
}

// ---------- Preço por país ----------

/**
 * Os preços do lote estão em euros (Portugal). Cada país tem um fator de custo de vida dos alimentos,
 * em unidades da moeda local (ex.: 1 € em Portugal ≈ R$ 4,2 de compras no Brasil). São valores
 * indicativos: dependem do supermercado e da época.
 */
export const PRICE_FACTOR: Record<Country, number> = { PT: 1, ES: 1.05, BR: 4.2, GB: 0.9, US: 1.2 };

export type PriceBand = { minMinor: number; maxMinor: number; currency: Currency };

export function recipePrice(country: Country, [min, max]: [number, number]): PriceBand {
  const f = PRICE_FACTOR[country];
  const half = (v: number) => Math.round(v * f * 2) / 2;
  const lo = half(min);
  const hi = Math.max(half(max), lo + 0.5);
  return { minMinor: Math.round(lo * 100), maxMinor: Math.round(hi * 100), currency: markets[country].currency };
}

// ---------- O que a API devolve ----------

export type RecipeState = { favorite: boolean; liked: boolean; toTry: boolean };
export const emptyRecipeState = (): RecipeState => ({ favorite: false, liked: false, toTry: false });

export type RecipeSummary = {
  slug: string;
  categories: RecipeCategory[];
  prepMin: number;
  cookMin: number;
  servings: number;
  difficulty: Difficulty;
  price: PriceBand;
  /** Energia por porção. */
  energyKcal: number;
  allergens: Allergen[];
  state: RecipeState;
  /** Alergénios da pessoa que a receita tem (só com consentimento de saúde). */
  conflicts: Allergen[];
  /** A receita não respeita a dieta do perfil (ex.: vegana). */
  dietConflict: boolean;
};

export type RecipeIngredientView = {
  key: IngredientKey;
  grams: number;
  qty: RecipeLine["qty"] | null;
  /** Nutrientes desta quantidade (a receita inteira, não a porção). */
  nutrients: Nutrients;
  /** Tabela de onde vieram; "none" para a água. */
  source: NutritionSource | "none";
  foodName: string | null;
  /** Alguns nutrientes não existiam nesta tabela e vieram de outra (ex.: açúcares na TACO). */
  gapFilled: boolean;
  allergens: Allergen[];
};

export type RecipeAdviceFood = { name: string };

export type RecipeView = RecipeSummary & {
  ingredients: RecipeIngredientView[];
  perServing: Nutrients;
  total: Nutrients;
  /** Conselhos do Módulo 3 (mesmas regras, por porção). Os nomes vêm como "ing:<chave>" para a app traduzir. */
  advice: import("./plates").Advice[];
  hazards: HazardSlug[];
  usedHealthData: boolean;
};

// ---------- Coerência entre categorias e ingredientes ----------

/**
 * Confirma que as categorias dizem a verdade (usado nos testes): "sem glúten" não pode ter glúten,
 * "vegana" não pode ter carne, ovos ou leite, "sem açúcar" não pode ter açúcar juntado, etc.
 * Devolve a lista de problemas (vazia = tudo certo).
 */
export function categoryProblems(r: RecipeDef): string[] {
  const defs = r.ingredients.map((l) => ingredientDef(l.key));
  const tags = new Set(defs.flatMap((d) => d.tags));
  const al = new Set(defs.flatMap((d) => d.allergens));
  const has = (c: RecipeCategory) => r.categories.includes(c);
  const out: string[] = [];
  if (has("gluten_free") && al.has("gluten")) out.push("gluten_free tem glúten");
  if (has("lactose_free") && al.has("milk")) out.push("lactose_free tem leite");
  const animal = ["meat", "processed_meat", "fish", "seafood"].some((t) => tags.has(t as FoodTag));
  if (has("vegetarian") && animal) out.push("vegetarian tem carne ou peixe");
  if (has("vegan") && (animal || tags.has("dairy") || tags.has("egg"))) out.push("vegan tem produto animal");
  if (has("sugar_free") && defs.some((d) => d.addedSugar)) out.push("sugar_free tem açúcar juntado");
  if (has("diabetic") && defs.some((d) => d.addedSugar)) out.push("diabetic tem açúcar juntado");
  if (has("vegan") && has("vegetarian")) out.push("vegan e vegetarian juntas (vegan já inclui)");
  if (r.cookMin + r.prepMin > 30 && has("quick")) out.push("quick demora mais de 30 min");
  if (has("juices") && r.cookMin > 0) out.push("juices não se cozinham");
  return out;
}
