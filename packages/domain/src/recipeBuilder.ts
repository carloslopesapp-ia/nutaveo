/**
 * Painel admin: construtor de receitas por país.
 *
 * Analogia: cada país tem a sua despensa (a tabela oficial). Uma receita só pode ir buscar ingredientes
 * à despensa do seu próprio país: "um prato do Reino Unido não leva um ingrediente que não existe no Reino Unido".
 * As contas nutricionais são só somas dos valores dessa despensa; nada é inventado.
 *
 * Linguagem informativa: nunca doses, diagnósticos ou prescrições.
 */
import type { Country, MarketLocale } from "./markets";
import { markets } from "./markets";
import { officialFoodTable, type FoodTableSource } from "./supermarket";
import { classifyFood, groupOfSubject, plainFoodText, type FoodSubject } from "./foodGroups";

// ---------- País, idioma e tabela ----------

/** A única tabela que uma receita deste país pode usar (sem recurso a CoFID/USDA, ao contrário da app). */
export const recipeFoodTable = (country: Country): FoodTableSource => officialFoodTable[country];

/** Idioma em que a receita é escrita (o do país). */
export const recipeLocale = (country: Country): MarketLocale => markets[country].locale;

// ---------- Estado, dificuldade ----------

export const recipeStatuses = ["draft", "published"] as const;
export type RecipeStatus = (typeof recipeStatuses)[number];

/** Dificuldade de 1 a 5 (o painel mostra-a em barras). */
export const difficultyLevels = [1, 2, 3, 4, 5] as const;
export type DifficultyLevel = (typeof difficultyLevels)[number];

export const RECIPE_LIMITS_ADMIN = {
  servingsMax: 50,
  gramsMax: 20000,
  minutesMax: 24 * 60,
  ingredientsMax: 80,
  stepsMax: 60,
  titleMax: 120,
  stepMax: 800,
  promptMax: 600,
} as const;

// ---------- Nutrientes ----------

/** Nutrientes do núcleo (colunas da tabela, mesmas chaves de Nutrients) e alargados (coluna ext). */
export const coreNutrientKeys = [
  "energyKcal", "proteinG", "carbsG", "sugarsG", "fatG", "saturatedFatG", "fiberG", "saltG",
  "calciumMg", "ironMg", "potassiumMg", "magnesiumMg",
] as const;
export const extNutrientKeys = [
  "monoFatG", "polyFatG", "transFatG", "cholesterolMg", "starchG", "waterG",
  "vitaminAUg", "vitaminDUg", "vitaminEMg", "vitaminKUg", "vitaminCMg", "thiaminMg", "riboflavinMg", "niacinMg",
  "vitaminB6Mg", "vitaminB12Ug", "folateUg", "phosphorusMg", "zincMg", "copperMg", "seleniumUg", "iodineUg",
  "manganeseMg", "sodiumMg",
] as const;
export const allNutrientKeys = [...coreNutrientKeys, ...extNutrientKeys] as const;
export type AnyNutrientKey = (typeof allNutrientKeys)[number];

export type NutrientGroup = "energy" | "macros" | "fats" | "vitamins" | "minerals" | "other";

/** Ordem e unidade de apresentação. `label` é a chave de texto no painel (admin.nut.<key>). */
export const nutrientLayout: { group: NutrientGroup; keys: AnyNutrientKey[] }[] = [
  { group: "energy", keys: ["energyKcal"] },
  { group: "macros", keys: ["proteinG", "carbsG", "sugarsG", "starchG", "fiberG"] },
  { group: "fats", keys: ["fatG", "saturatedFatG", "monoFatG", "polyFatG", "transFatG", "cholesterolMg"] },
  { group: "vitamins", keys: ["vitaminAUg", "vitaminDUg", "vitaminEMg", "vitaminKUg", "vitaminCMg", "thiaminMg", "riboflavinMg", "niacinMg", "vitaminB6Mg", "vitaminB12Ug", "folateUg"] },
  { group: "minerals", keys: ["calciumMg", "ironMg", "magnesiumMg", "phosphorusMg", "potassiumMg", "sodiumMg", "zincMg", "copperMg", "manganeseMg", "seleniumUg", "iodineUg"] },
  { group: "other", keys: ["saltG", "waterG"] },
];

export const nutrientUnit = (key: AnyNutrientKey): string =>
  key === "energyKcal" ? "kcal" : key.endsWith("Ug") ? "µg" : key.endsWith("Mg") ? "mg" : "g";

/** Valores por 100 g de um alimento: null/ausente = a tabela do país não mede (não é zero). */
export type FoodNutrients = Partial<Record<AnyNutrientKey, number | null>>;

export type NutrientTotal = {
  /** Soma na receita inteira (só dos ingredientes que têm o valor). */
  total: number | null;
  perServing: number | null;
  /** Quantos ingredientes a tabela do país não mede. >0 = valor possivelmente por baixo. */
  missing: number;
};
export type NutritionResult = Record<AnyNutrientKey, NutrientTotal>;

export type NutritionLine = { grams: number; per100g: FoodNutrients };

const round = (v: number) => Math.round(v * 100) / 100;

/**
 * Soma os nutrientes dos ingredientes. Um nutriente que nenhum ingrediente mede fica null ("n/d"),
 * não 0: assim a pessoa não confunde "não medido" com "não tem".
 */
export function computeNutrition(lines: NutritionLine[], servings: number): NutritionResult {
  const out = {} as NutritionResult;
  for (const key of allNutrientKeys) {
    let sum = 0;
    let measured = 0;
    for (const l of lines) {
      const v = l.per100g[key];
      if (typeof v === "number" && Number.isFinite(v)) {
        sum += (v * l.grams) / 100;
        measured++;
      }
    }
    out[key] = {
      total: measured === 0 ? null : round(sum),
      perServing: measured === 0 || servings <= 0 ? null : round(sum / servings),
      missing: lines.length - measured,
    };
  }
  return out;
}

/** Junta as colunas do núcleo e o JSON ext de um alimento num só objeto por 100 g. */
export function foodNutrients(core: Record<string, number | null> | null, ext: Record<string, number> | null): FoodNutrients {
  return { ...(ext ?? {}), ...(core ?? {}) } as FoodNutrients;
}

// ---------- Etiquetas (tags) ----------

export const recipeTagKeys = ["lactose", "gluten", "egg", "fish", "seafood", "nuts", "peanut", "soy", "sesame", "celery", "mustard", "meat", "animal"] as const;
export type RecipeTag = (typeof recipeTagKeys)[number];
export const isRecipeTag = (v: string): v is RecipeTag => (recipeTagKeys as readonly string[]).includes(v);

/**
 * Palavras (sem acentos, em PT, ES e EN) que denunciam um alergénio no nome do alimento.
 * É uma ajuda: o painel mostra as etiquetas calculadas e o Carlos pode juntar ou tirar.
 */
const tagWords: Partial<Record<RecipeTag, string>> = {
  gluten: "wheat trigo barley cevada rye centeio oat oats aveia pao bread pasta massa macarrao espaguete esparguete spaghetti noodle noodles flour farinha harina galleta galletas biscoito biscoitos bolacha biscuit biscuits cracker couscous cuscuz bulgur semola semolina seitan cerveja beer cereal cereais malte malt tortilla pizza croissant bolo cake",
  soy: "soy soya soja tofu tempeh miso edamame",
  sesame: "sesame sesamo gergelim tahini tahine",
  celery: "celery aipo apio",
  mustard: "mustard mostarda mostaza",
  peanut: "peanut peanuts amendoim amendoins cacahuete cacahuetes cacahuate groundnut",
};

/** Etiquetas que a receita merece, a partir dos alimentos (nome + prateleira do dicionário). */
export function tagsFromFoods(foods: { name: string; subject: string }[]): RecipeTag[] {
  const found = new Set<RecipeTag>();
  for (const f of foods) {
    const subject = (f.subject in groupOfSubject ? f.subject : classifyFood(f.name).subject) as FoodSubject;
    const group = groupOfSubject[subject];
    const words = new Set(plainFoodText(f.name).split(" "));
    if (group === "dairy") found.add("lactose");
    if (group === "eggs") found.add("egg");
    if (group === "fish") found.add("fish");
    if (group === "seafood") found.add("seafood");
    if (group === "nuts") found.add("nuts");
    if (group === "meat" || group === "cured") found.add("meat");
    if (group === "meat" || group === "cured" || group === "fish" || group === "seafood" || group === "eggs" || group === "dairy") found.add("animal");
    for (const [tag, list] of Object.entries(tagWords) as [RecipeTag, string][]) {
      if (list.split(" ").some((w) => words.has(w))) found.add(tag);
    }
  }
  return recipeTagKeys.filter((k) => found.has(k));
}

/** Etiquetas finais = calculadas + juntadas à mão − tiradas à mão. */
export function finalTags(auto: RecipeTag[], add: RecipeTag[], remove: RecipeTag[]): RecipeTag[] {
  const set = new Set<RecipeTag>([...auto, ...add]);
  for (const r of remove) set.delete(r);
  return recipeTagKeys.filter((k) => set.has(k));
}

// ---------- Custo ----------

export type CostSource = { item: string; price: string; store: string; url: string };
export type CostEstimate = {
  minMinor: number;
  maxMinor: number;
  currency: string;
  sources: CostSource[];
  note: string;
};

// ---------- O que a API devolve ao painel ----------

export type AdminCategory = {
  id: string;
  slug: string;
  names: Record<MarketLocale, string>;
  position: number;
  recipeCount: number;
};

export type AdminFoodHit = { source: FoodTableSource; code: string; name: string; subject: string; energyKcal: number | null };

export type AdminRecipeIngredient = {
  id: string;
  position: number;
  source: FoodTableSource;
  code: string;
  name: string;
  grams: number;
  note: string;
  /** Energia desta quantidade (para o painel mostrar a contribuição). */
  energyKcal: number | null;
};
export type AdminRecipeStep = { id: string; position: number; text: string };

export type AdminRecipeListItem = {
  id: string;
  country: Country;
  categoryId: string;
  title: string;
  status: RecipeStatus;
  servings: number;
  difficulty: DifficultyLevel;
  hasImage: boolean;
  updatedAt: string;
};

export type AdminRecipe = AdminRecipeListItem & {
  prepMin: number;
  cookMin: number;
  imagePrompt: string;
  imageKey: string | null;
  hasCandidate: boolean;
  ingredients: AdminRecipeIngredient[];
  steps: AdminRecipeStep[];
  nutrition: NutritionResult;
  tags: { auto: RecipeTag[]; add: RecipeTag[]; remove: RecipeTag[]; final: RecipeTag[] };
  cost: (CostEstimate & { checkedAt: string }) | null;
  /** O que a IA de imagem recebe: ajuda a perceber o que foi pedido. */
  imageBrief: string;
};

/**
 * Texto enviado à IA de imagem. A parte "por pessoa" é a que importa: as gramagens da receita
 * divididas pelas porções, para o prato mostrar UMA porção. Atenção: a IA desenha, não pesa;
 * por isso as gramas guardadas na receita é que são a referência, e a imagem é só ilustração.
 */
export function imageBrief(args: {
  title: string;
  servings: number;
  ingredients: { name: string; grams: number }[];
  steps: string[];
  userPrompt: string;
}): string {
  const per = args.ingredients.map((i) => `${i.name}: ${Math.round((i.grams / args.servings) * 10) / 10} g`).join("; ");
  const style = args.userPrompt.trim()
    ? args.userPrompt.trim()
    : "Single plated portion, isolated on a transparent background. No table, no glasses, no cutlery, no napkins, no props. Plain white round plate, shot from above at 45 degrees, soft natural light.";
  return [
    `Photorealistic food photo of ONE individual serving of "${args.title}" (the recipe makes ${args.servings} servings).`,
    `Quantities on the plate for ONE person: ${per}.`,
    args.steps.length ? `How it is prepared: ${args.steps.join(" ").slice(0, 700)}` : "",
    `Show only the food on the plate, with realistic proportions between the ingredients.`,
    style,
  ]
    .filter(Boolean)
    .join("\n");
}
