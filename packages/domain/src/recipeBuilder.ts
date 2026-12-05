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


// ---------- Unidades dos ingredientes ----------

/** Unidades que se podem usar numa receita. As contas nutricionais usam sempre gramas (ver toGrams). */
export const ingredientUnits = ["g", "un", "clove", "leaf", "qb", "kg", "oz", "lb", "ml", "cl", "dl", "l", "floz", "tsp", "tbsp", "cup"] as const;
export type IngredientUnit = (typeof ingredientUnits)[number];
/** Unidades "contadas" (ovo, dente de alho, folha de louro): precisam do peso de 1 unidade para dar gramas. */
export const countUnits: readonly IngredientUnit[] = ["un", "clove", "leaf"];
export const isCountUnit = (u: string) => (countUnits as readonly string[]).includes(u);
export const isIngredientUnit = (v: string): v is IngredientUnit => (ingredientUnits as readonly string[]).includes(v);

/** Unidades de líquidos (mostram-se juntas no seletor). */
export const liquidUnits: IngredientUnit[] = ["ml", "cl", "dl", "l", "floz", "tsp", "tbsp", "cup"];
export const isLiquidUnit = (u: IngredientUnit) => liquidUnits.includes(u);

/** Gramas (massa) ou mililitros (volume) que vale 1 unidade. */
const unitSize: Record<IngredientUnit, { kind: "mass" | "volume"; size: number }> = {
  g: { kind: "mass", size: 1 },
  un: { kind: "mass", size: 0 }, // peso de 1 unidade vem do ingrediente (unitGrams)
  clove: { kind: "mass", size: 0 }, // dente (de alho)
  leaf: { kind: "mass", size: 0 }, // folha (de louro, hortelã...)
  qb: { kind: "mass", size: 0 }, // q.b. (quanto baste): sem quantidade, só nos temperos
  kg: { kind: "mass", size: 1000 },
  oz: { kind: "mass", size: 28.3495 },
  lb: { kind: "mass", size: 453.592 },
  ml: { kind: "volume", size: 1 },
  cl: { kind: "volume", size: 10 },
  dl: { kind: "volume", size: 100 },
  l: { kind: "volume", size: 1000 },
  floz: { kind: "volume", size: 29.5735 },
  tsp: { kind: "volume", size: 5 },
  tbsp: { kind: "volume", size: 15 },
  cup: { kind: "volume", size: 240 },
};

/** Unidades mais usadas por país (a primeira de cada tipo fica à cabeça do seletor). */
export const preferredUnits = (country: Country): IngredientUnit[] =>
  country === "US" ? ["g", "un", "clove", "leaf", "qb", "oz", "lb", "cup", "tbsp", "tsp", "floz", "ml", "kg", "cl", "dl", "l"] : ["g", "un", "clove", "leaf", "qb", "kg", "ml", "dl", "cl", "l", "tbsp", "tsp", "cup", "oz", "lb", "floz"];

/**
 * Densidade (g por ml) para passar volume a gramas: óleos e azeites pesam menos que a água (≈0,92);
 * o resto conta como água (1,0). É uma estimativa: para ser exato, usa gramas.
 */
export function densityOf(name: string, subject: string): number {
  return subject === "fats" && /azeite|[oó]leo|aceite|\boil\b/i.test(name) ? 0.92 : 1;
}

/** Peso sugerido de 1 unidade (g) para alimentos que se contam, como o ovo. 0 = sem sugestão. */
export function suggestedUnitGrams(name: string, unit: string = "un"): number {
  if (unit === "un") return /\bovos?\b|\beggs?\b|\bhuevos?\b/i.test(name) ? 50 : 0;
  if (unit === "clove") return /\balhos?\b|\bgarlic\b|\bajos?\b/i.test(name) ? 4 : 0;
  return 0;
}

/**
 * Quantidade e unidade → gramas (arredondado a 0,1 g).
 * Em "un", dente ou folha (ex.: 2 ovos) conta o peso de 1 unidade (unitGrams).
 */
export function toGrams(qty: number, unit: IngredientUnit, density = 1, unitGrams = 0): number {
  if (isCountUnit(unit)) return Math.round(qty * unitGrams * 10) / 10;
  if (unit === "qb") return 0;
  const u = unitSize[unit];
  return Math.round(qty * u.size * (u.kind === "volume" ? density : 1) * 10) / 10;
}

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
  descriptionMax: 600,
  seasoningsMax: 30,
  seasoningNameMax: 80,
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
/** As 13 etiquetas de origem (a API calcula-as). O painel pode criar mais (tabela recipe_tag), por isso a chave é texto livre. */
export const builtinTagKeys: readonly string[] = recipeTagKeys;
export type RecipeTag = string;
export const isTagKey = (v: string) => /^[a-z0-9_-]{2,40}$/.test(v);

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

/** Palavras escritas pelo Carlos (separadas por espaços, vírgulas ou linhas) → lista sem acentos e em minúsculas. */
export function tagWordList(text: string): string[] {
  return plainFoodText(text).split(/[\s,;]+/).filter((w) => w.length >= 2);
}

/**
 * Etiquetas que a receita merece, a partir dos alimentos (nome + prateleira do dicionário).
 * `extra` = palavras-chave juntadas no painel (para etiquetas novas ou para reforçar as de origem).
 * `order` = ordem das etiquetas no painel (se faltar, as de origem e depois as novas).
 */
export function tagsFromFoods(foods: { name: string; subject: string }[], extra: { key: string; words: string }[] = [], order?: string[]): RecipeTag[] {
  const found = new Set<RecipeTag>();
  const extraWords = extra.map((e) => ({ key: e.key, list: tagWordList(e.words) }));
  for (const f of foods) {
    const subject = (f.subject in groupOfSubject ? f.subject : classifyFood(f.name).subject) as FoodSubject;
    const group = groupOfSubject[subject];
    const words = new Set(plainFoodText(f.name).split(" "));
    // "lulas" conta como "lula": também se comparam as palavras sem o s/es do fim.
    for (const w of [...words]) {
      if (w.length > 3 && w.endsWith("s")) words.add(w.slice(0, -1));
      if (w.length > 4 && w.endsWith("es")) words.add(w.slice(0, -2));
    }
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
    for (const e of extraWords) if (e.list.some((w) => words.has(w))) found.add(e.key);
  }
  return sortTags([...found], order);
}

function sortTags(keys: string[], order?: string[]): string[] {
  const rank = new Map((order ?? [...recipeTagKeys]).map((k, i) => [k, i]));
  return [...new Set(keys)].sort((a, b) => (rank.get(a) ?? 9999) - (rank.get(b) ?? 9999) || a.localeCompare(b));
}

/** Etiquetas finais = calculadas + juntadas à mão − tiradas à mão. */
export function finalTags(auto: RecipeTag[], add: RecipeTag[], remove: RecipeTag[], order?: string[]): RecipeTag[] {
  const set = new Set<RecipeTag>([...auto, ...add]);
  for (const r of remove) set.delete(r);
  return sortTags([...set], order);
}

/** Etiqueta no painel (as de origem não se apagam; os nomes existem nos 5 idiomas). */
export type AdminTag = {
  key: string;
  names: Record<MarketLocale, string>;
  /** Palavras que, aparecendo no nome de um ingrediente, juntam a etiqueta sozinha. */
  words: string;
  builtin: boolean;
  position: number;
  recipeCount: number;
};

// ---------- Custo ----------

export type CostSource = {
  item: string;
  price: string;
  store: string;
  url: string;
  /** Gramas usadas deste ingrediente na receita (para pesquisar o preço noutro supermercado). */
  grams?: number;
  /** Custo da quantidade usada, em cêntimos (faixa: marca mais barata a marca média). Sem isto, o custo é antigo e não se recalcula item a item. */
  minMinor?: number;
  maxMinor?: number;
  /** Nome do ingrediente da receita a que esta linha corresponde (a IA copia-o do pedido). */
  ingredient?: string;
};

const MATCH_STOP = new Set(["cru", "crua", "crus", "cruas", "cozido", "cozida", "fresco", "fresca", "de", "da", "do", "das", "dos", "em", "com", "e", "raw", "fresh", "cooked", "crudo", "cruda", "el", "la", "los", "las", "y", "con"]);
const nameTokens = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\(.*?\)/g, " ")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1 && !MATCH_STOP.has(w));

/** Os dois nomes falam do mesmo produto? ("Azeite (4 marcas)" ~ "Azeite virgem extra (73,6 g ≈ 80 ml)"; "Cherne cru" ~ "Posta de cherne"). */
export function sameIngredientName(a: string, b: string): boolean {
  const ta = nameTokens(a);
  const tb = nameTokens(b);
  if (ta.length === 0 || tb.length === 0) return false;
  const [short, long] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  return short.every((w) => long.includes(w)) || ta[0] === tb[0];
}

/** Para cada linha de preço, o ingrediente da receita a que pertence (cada ingrediente só uma vez). */
export function matchCostLines(ingredients: { name: string }[], sources: CostSource[]): (number | null)[] {
  const taken = new Set<number>();
  const out: (number | null)[] = sources.map(() => null);
  const pick = (si: number, test: (ing: string) => boolean) => {
    const idx = ingredients.findIndex((x, k) => !taken.has(k) && test(x.name));
    if (idx >= 0) {
      taken.add(idx);
      out[si] = idx;
    }
  };
  // 1.º os nomes exatos, depois os parecidos.
  sources.forEach((x, si) => pick(si, (n) => n.trim().toLowerCase() === (x.ingredient ?? x.item).trim().toLowerCase()));
  sources.forEach((x, si) => out[si] === null && pick(si, (n) => sameIngredientName(n, x.ingredient ?? x.item) || sameIngredientName(n, x.item)));
  return out;
}

/** Ingredientes da receita que não têm nenhuma linha de preço. */
export function unpricedIngredients<T extends { name: string }>(ingredients: T[], sources: CostSource[]): T[] {
  const used = new Set(matchCostLines(ingredients, sources).filter((x): x is number => x !== null));
  return ingredients.filter((_, k) => !used.has(k));
}

/** Totais da receita = soma das linhas. Só existem se TODAS as linhas têm valores (custos antigos não têm). */
export function costTotals(sources: CostSource[]): { minMinor: number; maxMinor: number } | null {
  if (sources.length === 0) return null;
  let min = 0;
  let max = 0;
  for (const x of sources) {
    if (typeof x.minMinor !== "number" || typeof x.maxMinor !== "number") return null;
    min += x.minMinor;
    max += x.maxMinor;
  }
  return { minMinor: Math.round(min), maxMinor: Math.round(max) };
}
export type CostEstimate = {
  minMinor: number;
  maxMinor: number;
  currency: string;
  sources: CostSource[];
  note: string;
  /** Supermercado escolhido para a pesquisa (vazio = qualquer cadeia do país). */
  supermarket?: string;
};

/** Supermercado do país onde a IA pode procurar preços (o domínio limita a pesquisa a esse site). */
export type AdminSupermarket = { id: string; country: Country; name: string; domain: string; position: number };

// ---------- O que a API devolve ao painel ----------

export type AdminCategory = {
  id: string;
  slug: string;
  names: Record<MarketLocale, string>;
  position: number;
  recipeCount: number;
};

/** Refeição (pequeno-almoço, almoço...): tem a mesma forma que a categoria. */
export type AdminMeal = AdminCategory;

export type AdminFoodHit = { source: FoodTableSource; code: string; name: string; subject: string; energyKcal: number | null };

/** Tempero (sal, alho, louro...): texto livre com a medida ao lado; não entra nas contas nutricionais. */
export type AdminSeasoning = { id: string; position: number; name: string; qty: number; unit: IngredientUnit };

export type AdminRecipeIngredient = {
  id: string;
  position: number;
  source: FoodTableSource;
  code: string;
  /** Nome que a receita mostra (o texto editado, ou o da tabela se não foi mudado). */
  name: string;
  /** Nome na tabela oficial do país. */
  foodName: string;
  /** Texto escrito à mão ("" = usa o da tabela). */
  label: string;
  qty: number;
  unit: IngredientUnit;
  /** Peso de 1 unidade em gramas (só quando a unidade é "un"). */
  unitGrams: number;
  /** Gramas usadas nas contas (qty × unidade; volume × densidade). */
  grams: number;
  note: string;
  /** Energia desta quantidade (para o painel mostrar a contribuição). */
  energyKcal: number | null;
};
export type AdminRecipeStep = { id: string; position: number; text: string };
/** As 3 listas de texto da receita: modo de preparo, benefícios para a saúde, substituições inteligentes. */
export const recipeListKinds = ["step", "benefit", "substitution"] as const;
export type RecipeListKind = (typeof recipeListKinds)[number];

export type AdminRecipeListItem = {
  id: string;
  country: Country;
  categoryId: string;
  /** Refeição escolhida ("" = nenhuma). */
  mealId: string;
  title: string;
  status: RecipeStatus;
  servings: number;
  difficulty: DifficultyLevel;
  hasImage: boolean;
  updatedAt: string;
};

export type AdminRecipe = AdminRecipeListItem & {
  /** Descrição curta, por baixo do título. */
  description: string;
  prepMin: number;
  cookMin: number;
  imagePrompt: string;
  imageKey: string | null;
  hasCandidate: boolean;
  ingredients: AdminRecipeIngredient[];
  seasonings: AdminSeasoning[];
  steps: AdminRecipeStep[];
  benefits: AdminRecipeStep[];
  substitutions: AdminRecipeStep[];
  nutrition: NutritionResult;
  tags: { auto: RecipeTag[]; add: RecipeTag[]; remove: RecipeTag[]; final: RecipeTag[]; catalog: { key: string; names: Record<MarketLocale, string> }[] };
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
  seasonings?: string[];
}): string {
  const per = args.ingredients.map((i) => `${i.name}: ${Math.round((i.grams / args.servings) * 10) / 10} g`).join("; ");
  const style = args.userPrompt.trim()
    ? args.userPrompt.trim()
    : "Single plated portion, isolated on a transparent background. No table, no glasses, no cutlery, no napkins, no props. Plain white round plate, shot from above at 45 degrees, soft natural light.";
  return [
    `Photorealistic food photo of ONE individual serving of "${args.title}" (the recipe makes ${args.servings} servings).`,
    `Quantities on the plate for ONE person: ${per}.`,
    args.seasonings?.length ? `Seasoned with (do not show as separate piles): ${args.seasonings.join(", ")}.` : "",
    args.steps.length ? `How it is prepared: ${args.steps.join(" ").slice(0, 700)}` : "",
    `Show only the food on the plate, with realistic proportions between the ingredients.`,
    style,
  ]
    .filter(Boolean)
    .join("\n");
}
