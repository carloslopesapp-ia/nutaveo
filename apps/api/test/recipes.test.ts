/**
 * Módulo 5: receitas.
 * A Ana abre o livro de receitas, vê uma, marca favoritas e junta os ingredientes à lista de compras.
 * Também confirmamos que as contas batem certo com as tabelas oficiais e que as categorias dizem a verdade.
 */
import { describe, expect, it } from "vitest";
import {
  PRICE_FACTOR,
  categoryProblems,
  countries,
  foodTablesFor,
  ingredientDef,
  ingredientKeys,
  recipeAllergens,
  recipeBySlug,
  recipeCategories,
  recipePrice,
  recipes,
  type RecipeSummary,
  type RecipeView,
  type ShoppingItem,
} from "@nutaveo/domain";
import { loadRecipes, type RecipesContent } from "@nutaveo/i18n/recipes";
import { locales } from "@nutaveo/i18n";
import * as schema from "../src/db/schema";
import { linkFrom, setup } from "./helpers";

const ana = { name: "Ana", email: "ana@example.com", password: "uma-frase-segura-123", locale: "pt-PT" };

async function signedIn(opts: { country?: string; diet?: string | null } = {}) {
  const ctx = await setup();
  const b = ctx.browser();
  await b.req("POST", "/auth/sign-up/email", ana);
  const url = new URL(linkFrom(ctx.outbox.at(-1)!));
  await b.req("GET", url.pathname + url.search);
  await b.req("POST", "/me/consents", { type: "terms", granted: true });
  await b.req("PUT", "/me/profile", {
    displayName: "Ana", birthYear: 1970, sex: null, country: opts.country ?? "PT", heightCm: null, weightKg: null, activityLevel: null, diet: opts.diet ?? null,
  });
  return { ...ctx, b };
}

describe("o livro de receitas (dados)", () => {
  it("tem receitas em todas as categorias pedidas", () => {
    const used = new Set(recipes.flatMap((r) => r.categories));
    expect(recipeCategories.filter((c) => !used.has(c))).toEqual([]);
  });

  it("slugs únicos e quantidades válidas", () => {
    expect(new Set(recipes.map((r) => r.slug)).size).toBe(recipes.length);
    for (const r of recipes) {
      expect(r.servings).toBeGreaterThan(0);
      expect(r.priceEur[1]).toBeGreaterThanOrEqual(r.priceEur[0]);
      expect(r.ingredients.length).toBeGreaterThan(0);
      for (const l of r.ingredients) {
        expect(l.grams, `${r.slug}/${l.key}`).toBeGreaterThan(0);
        expect(ingredientDef(l.key)).toBeDefined();
      }
    }
  });

  it("as categorias dizem a verdade (sem glúten, sem lactose, vegana, sem açúcar...)", () => {
    for (const r of recipes) expect(categoryProblems(r), r.slug).toEqual([]);
  });

  it("os alergénios saem dos ingredientes", () => {
    expect(recipeAllergens(recipeBySlug("hummus")!)).toEqual(["sesame"]);
    expect(recipeAllergens(recipeBySlug("panquecas-banana-aveia")!)).toEqual(["gluten", "eggs"]);
    expect(recipeAllergens(recipeBySlug("caldo-verde")!)).toEqual([]);
  });

  it("o preço muda com o país e a moeda", () => {
    expect(recipePrice("PT", [3, 5])).toEqual({ minMinor: 300, maxMinor: 500, currency: "EUR" });
    expect(recipePrice("BR", [3, 5])).toMatchObject({ currency: "BRL", minMinor: 1250, maxMinor: 2100 });
    expect(recipePrice("US", [0.5, 1]).currency).toBe("USD");
    expect(recipePrice("GB", [1, 1]).maxMinor).toBeGreaterThan(recipePrice("GB", [1, 1]).minMinor);
    expect(Object.keys(PRICE_FACTOR).sort()).toEqual([...countries].sort());
  });
});

describe("as contas batem certo com as tabelas", () => {
  it("todos os alimentos existem na base e são parecidos com o USDA", async () => {
    const { db } = await setup();
    const rows = await db.select().from(schema.foodComposition);
    const byKey = new Map(rows.map((r) => [`${r.source}:${r.code}`, JSON.parse(r.per100g) as { energyKcal: number }]));
    const problems: string[] = [];
    for (const key of ingredientKeys) {
      const def = ingredientDef(key);
      if (def.zero) continue;
      // folhas de rabanete: o USDA não tem a linha; ficam INSA + CoFID
      if (!def.foods.usda && key !== "radish_leaves") problems.push(`${key}: falta USDA`);
      const ref = def.foods.usda ? byKey.get(`usda:${def.foods.usda}`) : undefined;
      for (const [source, code] of Object.entries(def.foods)) {
        const row = byKey.get(`${source}:${code}`);
        if (!row) {
          problems.push(`${key}: ${source}:${code} não existe`);
          continue;
        }
        if (ref && source !== "usda") {
          const diff = Math.abs(row.energyKcal - ref.energyKcal);
          if (diff > 25 && diff / Math.max(ref.energyKcal, 1) > 0.45) problems.push(`${key}: ${source} ${row.energyKcal} kcal vs USDA ${ref.energyKcal}`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it("cada país tem as receitas com nutrientes e a tabela certa à cabeça", async () => {
    const ctx = await signedIn();
    for (const [country, first] of [["PT", "insa"], ["BR", "taco"], ["GB", "cofid"], ["US", "usda"], ["ES", "efsa"]] as const) {
      await ctx.b.req("PUT", "/me/profile", { displayName: "Ana", birthYear: 1970, sex: null, country, heightCm: null, weightKg: null, activityLevel: null, diet: null });
      const v = (await (await ctx.b.req("GET", "/me/recipes/molho-tomate")).json()) as RecipeView;
      expect(foodTablesFor(country)[0]).toBe(first);
      const tomato = v.ingredients.find((i) => i.key === "canned_tomato")!;
      expect(["insa", "taco", "cofid", "usda", "efsa"]).toContain(tomato.source);
      expect(v.perServing.energyKcal).toBeGreaterThan(80);
      expect(v.perServing.energyKcal).toBeLessThan(250);
    }
  });

  it("receitas para diabéticos: poucos açúcares e hidratos moderados por porção", async () => {
    const ctx = await signedIn();
    for (const r of recipes.filter((r) => r.categories.includes("diabetic"))) {
      const v = (await (await ctx.b.req("GET", `/me/recipes/${r.slug}`)).json()) as RecipeView;
      expect(v.perServing.carbsG, r.slug).toBeLessThanOrEqual(45);
      expect(v.perServing.sugarsG, r.slug).toBeLessThanOrEqual(10);
    }
  });

  it("receitas baixa caloria têm até 150 kcal por porção; águas e chás quase nada", async () => {
    const ctx = await signedIn();
    for (const r of recipes.filter((r) => r.categories.includes("low_calorie"))) {
      const v = (await (await ctx.b.req("GET", `/me/recipes/${r.slug}`)).json()) as RecipeView;
      expect(v.perServing.energyKcal, r.slug).toBeLessThanOrEqual(150);
    }
    const water = (await (await ctx.b.req("GET", "/me/recipes/agua-pepino-hortela")).json()) as RecipeView;
    expect(water.perServing.energyKcal).toBeLessThanOrEqual(10);
  });
});

describe("a Ana usa as receitas", () => {
  it("precisa de sessão; a imagem é pública e o resto não", async () => {
    const ctx = await setup();
    const b = ctx.browser();
    expect((await b.req("GET", "/me/recipes")).status).toBe(401);
    expect((await b.req("GET", "/recipes/caldo-verde/image")).status).toBe(404);
    await ctx.photos.put("recipes/caldo-verde.webp", new Uint8Array([1, 2, 3]), "image/webp");
    const res = await b.req("GET", "/recipes/caldo-verde/image");
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/webp");
    // A app (outro endereço) mostra a imagem com <img>: sem isto o browser bloqueia-a.
    expect(res.headers.get("Cross-Origin-Resource-Policy")).toBe("cross-origin");
    expect((await b.req("GET", "/recipes/nao-existe/image")).status).toBe(404);
  });

  it("vê a lista com preço em euros e energia por porção", async () => {
    const ctx = await signedIn();
    const { recipes: list } = (await (await ctx.b.req("GET", "/me/recipes")).json()) as { recipes: RecipeSummary[] };
    expect(list).toHaveLength(recipes.length);
    const caldo = list.find((r) => r.slug === "caldo-verde")!;
    expect(caldo.price).toEqual({ minMinor: 300, maxMinor: 500, currency: "EUR" });
    expect(caldo.energyKcal).toBeGreaterThan(100);
    expect(caldo.state).toEqual({ favorite: false, liked: false, toTry: false });
  });

  it("no Brasil o preço vem em reais", async () => {
    const ctx = await signedIn({ country: "BR" });
    const v = (await (await ctx.b.req("GET", "/me/recipes/caldo-verde")).json()) as RecipeView;
    expect(v.price.currency).toBe("BRL");
  });

  it("a ficha tem nutrientes por ingrediente, fonte e perigos", async () => {
    const ctx = await signedIn();
    const v = (await (await ctx.b.req("GET", "/me/recipes/frango-air-fryer")).json()) as RecipeView;
    expect(v.ingredients[0]).toMatchObject({ key: "chicken_breast", source: "insa" });
    expect(v.ingredients[0]!.foodName).toContain("Frango");
    expect(v.total.proteinG).toBeGreaterThan(v.perServing.proteinG);
    expect(v.hazards).toContain("temperaturas");
    expect((await ctx.b.req("GET", "/me/recipes/nada")).status).toBe(404);
  });

  it("marca favorita, gosto e experimentar; tirar tudo apaga a linha", async () => {
    const ctx = await signedIn();
    let r = await ctx.b.req("PUT", "/me/recipes/gazpacho/state", { favorite: true, toTry: true });
    expect(await r.json()).toEqual({ favorite: true, liked: false, toTry: true });
    r = await ctx.b.req("PUT", "/me/recipes/gazpacho/state", { liked: true });
    expect(await r.json()).toEqual({ favorite: true, liked: true, toTry: true });
    const { recipes: list } = (await (await ctx.b.req("GET", "/me/recipes")).json()) as { recipes: RecipeSummary[] };
    expect(list.find((x) => x.slug === "gazpacho")!.state.liked).toBe(true);
    await ctx.b.req("PUT", "/me/recipes/gazpacho/state", { favorite: false, liked: false, toTry: false });
    expect(await ctx.db.select().from(schema.recipeState)).toHaveLength(0);
    expect((await ctx.b.req("PUT", "/me/recipes/gazpacho/state", {})).status).toBe(400);
    expect((await ctx.b.req("PUT", "/me/recipes/nada/state", { favorite: true })).status).toBe(404);
  });

  it("junta os ingredientes à lista de compras sem repetir", async () => {
    const ctx = await signedIn();
    await ctx.b.req("POST", "/me/shopping", { text: "Cebola" });
    const r = await ctx.b.req("POST", "/me/shopping/batch", { texts: ["cebola", "Batata 400 g", "Couve 150 g", "Batata 400 g"] });
    expect(r.status).toBe(201);
    expect(await r.json()).toEqual({ added: 2, skipped: 2 });
    const list = (await (await ctx.b.req("GET", "/me/shopping")).json()) as ShoppingItem[];
    expect(list.map((i) => i.text).sort()).toEqual(["Batata 400 g", "Cebola", "Couve 150 g"]);
    expect((await ctx.b.req("POST", "/me/shopping/batch", { texts: [] })).status).toBe(400);
  });

  it("avisa de alergias e dieta só com consentimento de saúde, e nunca as devolve", async () => {
    const ctx = await signedIn({ diet: "vegan" });
    let { recipes: list } = (await (await ctx.b.req("GET", "/me/recipes")).json()) as { recipes: RecipeSummary[] };
    expect(list.find((r) => r.slug === "omelete-espinafres")!.dietConflict).toBe(true);
    expect(list.find((r) => r.slug === "gazpacho")!.dietConflict).toBe(false);
    expect(list.every((r) => r.conflicts.length === 0)).toBe(true);
    await ctx.b.req("POST", "/me/consents", { type: "health_data", granted: true });
    await ctx.b.req("PUT", "/me/health", { conditions: ["celiac_disease", "diabetes_type2"], allergies: ["sesame"] });
    list = ((await (await ctx.b.req("GET", "/me/recipes")).json()) as { recipes: RecipeSummary[] }).recipes;
    expect(list.find((r) => r.slug === "hummus")!.conflicts).toEqual(["sesame"]);
    expect(list.find((r) => r.slug === "panquecas-banana-aveia")!.conflicts).toEqual(["gluten"]);
    const v = (await (await ctx.b.req("GET", "/me/recipes/panquecas-banana-aveia")).json()) as RecipeView;
    expect(v.usedHealthData).toBe(true);
    expect(v.advice.map((a) => a.code)).toContain("celiac_gluten");
    expect(JSON.stringify(v)).not.toContain("celiac_disease");
  });

  it("o export inclui as marcas e apagar a conta apaga-as", async () => {
    const ctx = await signedIn();
    await ctx.b.req("PUT", "/me/recipes/gazpacho/state", { favorite: true });
    const data = (await (await ctx.b.req("GET", "/me/export")).json()) as { recipeMarks: { recipe: string; favorite: boolean }[] };
    expect(data.recipeMarks).toMatchObject([{ recipe: "gazpacho", favorite: true }]);
    await ctx.b.req("DELETE", "/me", { confirm: "DELETE" });
    expect(await ctx.db.select().from(schema.recipeState)).toHaveLength(0);
  });
});

describe("os textos", () => {
  it("cada idioma tem todas as receitas, passos, ingredientes e categorias", async () => {
    for (const locale of locales) {
      const c: RecipesContent = await loadRecipes(locale);
      for (const r of recipes) {
        const text = c.recipes[r.slug];
        expect(text, `${locale}/${r.slug}`).toBeDefined();
        expect(text!.title.length).toBeGreaterThan(2);
        expect(text!.description.length).toBeGreaterThan(10);
        expect(text!.steps.length, `${locale}/${r.slug} passos`).toBeGreaterThanOrEqual(3);
      }
      for (const key of ingredientKeys) expect(c.ingredients[key], `${locale}/${key}`).toBeTruthy();
    }
  });

  it("os idiomas têm o mesmo número de passos por receita", async () => {
    const all = await Promise.all(locales.map((l) => loadRecipes(l)));
    for (const r of recipes) expect(new Set(all.map((c) => c.recipes[r.slug]!.steps.length)).size, r.slug).toBe(1);
  });
});
