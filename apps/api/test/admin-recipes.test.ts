/** Painel admin: receitas por país. Regra de ouro: ingredientes só da tabela do país da receita. */
import { describe, expect, it } from "vitest";
import type { AdminCategory, AdminFoodHit, AdminRecipe } from "@nutaveo/domain";
import { fakeCost } from "../src/ai/cost";
import { fakeImages } from "../src/ai/images";
import { linkFrom, setup } from "./helpers";

const carlos = { name: "Carlos", email: "admin@example.com", password: "uma-frase-segura-123", locale: "pt-PT" };
const ana = { name: "Ana", email: "ana@example.com", password: "uma-frase-segura-123", locale: "pt-PT" };
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2]);

async function admin(opts: Parameters<typeof setup>[0] = {}) {
  const ctx = await setup({ adminEmails: ["admin@example.com"], ...opts });
  const b = ctx.browser();
  await b.req("POST", "/auth/sign-up/email", carlos);
  const link = new URL(linkFrom(ctx.outbox.at(-1)!));
  await b.req("GET", link.pathname + link.search);
  const json = async <T>(method: string, path: string, body?: unknown) => {
    const res = await b.req(method, path, body);
    return { status: res.status, body: (await res.json().catch(() => null)) as T };
  };
  return { ctx, b, json };
}

type Admin = Awaited<ReturnType<typeof admin>>;
const find = async (a: Admin, country: string, q: string) => (await a.json<{ foods: AdminFoodHit[] }>("GET", `/admin/foods?country=${country}&q=${encodeURIComponent(q)}`)).body.foods;
const newRecipe = async (a: Admin, country: string, title = "Arroz simples", servings = 2) => {
  const r = await a.json<{ id: string }>("POST", "/admin/recipes", { country, categoryId: "cat_traditional", title, servings });
  expect(r.status).toBe(200);
  return r.body.id;
};

describe("receitas no painel: acesso e categorias", () => {
  it("só o admin entra", async () => {
    const ctx = await setup({ adminEmails: ["admin@example.com"] });
    const b = ctx.browser();
    expect((await b.req("GET", "/admin/recipes")).status).toBe(401);
    await b.req("POST", "/auth/sign-up/email", ana);
    const link = new URL(linkFrom(ctx.outbox.at(-1)!));
    await b.req("GET", link.pathname + link.search);
    expect((await b.req("GET", "/admin/recipes")).status).toBe(403);
    expect((await b.req("POST", "/admin/recipe-categories", {})).status).toBe(403);
  });

  it("CRUD de categorias; não apaga uma categoria em uso", async () => {
    const a = await admin();
    const list = await a.json<{ categories: AdminCategory[] }>("GET", "/admin/recipe-categories");
    expect(list.body.categories.map((c) => c.slug)).toContain("vegan");
    const names = { "pt-PT": "Raw", "pt-BR": "Raw", "es-ES": "Crudo", "en-GB": "Raw", "en-US": "Raw" };
    const created = await a.json<{ id: string }>("POST", "/admin/recipe-categories", { slug: "raw", names });
    expect(created.status).toBe(200);
    expect((await a.json("POST", "/admin/recipe-categories", { slug: "raw", names })).status).toBe(409);
    expect((await a.json("POST", "/admin/recipe-categories", { slug: "x", names: { "pt-PT": "só um idioma" } })).status).toBe(400);
    expect((await a.json("PUT", `/admin/recipe-categories/${created.body.id}`, { slug: "raw", names: { ...names, "pt-PT": "Crus" } })).status).toBe(200);
    const rec = await a.json<{ id: string }>("POST", "/admin/recipes", { country: "PT", categoryId: created.body.id, title: "Salada", servings: 1 });
    expect((await a.json("DELETE", `/admin/recipe-categories/${created.body.id}`)).status).toBe(409);
    await a.json("DELETE", `/admin/recipes/${rec.body.id}`);
    expect((await a.json("DELETE", `/admin/recipe-categories/${created.body.id}`)).status).toBe(200);
  });
});

describe("receitas no painel: ingredientes só do país", () => {
  it("a pesquisa devolve só a tabela do país (sem acentos)", async () => {
    const a = await admin();
    const pt = await find(a, "PT", "arroz");
    expect(pt.length).toBeGreaterThan(0);
    expect(pt.every((f) => f.source === "insa")).toBe(true);
    const pao = await find(a, "PT", "pao");
    expect(pao.some((f) => /pão/i.test(f.name))).toBe(true);
    expect((await find(a, "GB", "rice")).every((f) => f.source === "cofid")).toBe(true);
    expect((await find(a, "US", "rice")).every((f) => f.source === "usda")).toBe(true);
    expect((await find(a, "BR", "arroz")).every((f) => f.source === "taco")).toBe(true);
    expect((await find(a, "ES", "arroz")).every((f) => f.source === "efsa")).toBe(true);
    expect(await find(a, "PT", "")).toEqual([]);
    expect((await find(a, "PT", "a")).length).toBeGreaterThan(0);
    expect((await a.json("GET", "/admin/foods?country=XX&q=arroz")).status).toBe(400);
  });

  it("recusa ingredientes de outro país e alimentos que não existem", async () => {
    const a = await admin();
    const ukFood = (await find(a, "GB", "olive oil"))[0]!;
    const ptFood = (await find(a, "PT", "azeite"))[0]!;
    const id = await newRecipe(a, "PT");
    // Código do Reino Unido numa receita de Portugal: o código não existe na tabela INSA.
    expect((await a.json("POST", `/admin/recipes/${id}/ingredients`, { code: ukFood.code, qty: 10 })).status).toBe(422);
    // Mesmo pedindo a tabela do Reino Unido à força.
    const forced = await a.json<{ error: string; expected: string }>("POST", `/admin/recipes/${id}/ingredients`, { source: "cofid", code: ukFood.code, qty: 10 });
    expect(forced.status).toBe(422);
    expect(forced.body).toMatchObject({ error: "wrong_table", expected: "insa" });
    expect((await a.json("POST", `/admin/recipes/${id}/ingredients`, { code: "nao-existe", qty: 10 })).status).toBe(422);
    expect((await a.json("POST", `/admin/recipes/${id}/ingredients`, { code: ptFood.code, qty: 0 })).status).toBe(400);
    expect((await a.json("POST", `/admin/recipes/${id}/ingredients`, { code: ptFood.code, qty: 15 })).status).toBe(200);
  });

  it("pesquisa no plural: 'lulas' também encontra 'lula'", async () => {
    const a = await admin();
    const sing = await find(a, "PT", "lula");
    const plural = await find(a, "PT", "lulas");
    expect(sing.length).toBeGreaterThan(0);
    expect(plural.map((f) => f.code)).toEqual(expect.arrayContaining(sing.map((f) => f.code)));
  });

  it("unidades: azeite em dl/colher vira gramas pela densidade; nome editável", async () => {
    const a = await admin();
    const id = await newRecipe(a, "PT");
    const oil = (await find(a, "PT", "azeite"))[0]!;
    const rice = (await find(a, "PT", "arroz"))[0]!;
    // 1 dl de azeite = 100 ml × 0,92 = 92 g
    const r1 = await a.json<{ grams: number }>("POST", `/admin/recipes/${id}/ingredients`, { code: oil.code, qty: 1, unit: "dl", label: "Azeite virgem extra" });
    expect(r1.status).toBe(200);
    expect(r1.body.grams).toBeCloseTo(92, 0);
    // arroz em ml usa densidade 1 (1 colher de sopa = 15 g)
    await a.json("POST", `/admin/recipes/${id}/ingredients`, { code: rice.code, qty: 2, unit: "tbsp" });
    expect((await a.json("POST", `/admin/recipes/${id}/ingredients`, { code: rice.code, qty: 1, unit: "xx" })).status).toBe(400);
    let r = (await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body;
    const first = r.ingredients[0]!;
    expect(first).toMatchObject({ qty: 1, unit: "dl", name: "Azeite virgem extra", foodName: oil.name });
    expect(first.grams).toBeCloseTo(92, 0);
    expect(r.ingredients[1]!.grams).toBe(30);
    // Mudar só o nome mantém a quantidade; nome igual ao da tabela limpa o texto à mão.
    expect((await a.json("PUT", `/admin/recipes/${id}/ingredients/${first.id}`, { label: "Azeite" })).status).toBe(200);
    expect((await a.json("PUT", `/admin/recipes/${id}/ingredients/${first.id}`, { qty: 2, unit: "tbsp" })).status).toBe(200);
    r = (await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body;
    expect(r.ingredients[0]).toMatchObject({ qty: 2, unit: "tbsp", name: "Azeite" });
    expect(r.ingredients[0]!.grams).toBeCloseTo(27.6, 1);
    expect((await a.json("PUT", `/admin/recipes/${id}/ingredients/${first.id}`, { label: oil.name })).status).toBe(200);
    r = (await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body;
    expect(r.ingredients[0]).toMatchObject({ label: "", name: oil.name });
  });

  it("unidade 'un': ovo × peso de 1 unidade; sem peso é recusado", async () => {
    const a = await admin();
    const id = await newRecipe(a, "PT");
    const egg = (await find(a, "PT", "ovo"))[0]!;
    expect((await a.json("POST", `/admin/recipes/${id}/ingredients`, { code: egg.code, qty: 2, unit: "un" })).status).toBe(400);
    const ok = await a.json<{ grams: number }>("POST", `/admin/recipes/${id}/ingredients`, { code: egg.code, qty: 2, unit: "un", unitGrams: 50 });
    expect(ok.status).toBe(200);
    expect(ok.body.grams).toBe(100);
    let r = (await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body;
    const ing = r.ingredients[0]!;
    expect(ing).toMatchObject({ qty: 2, unit: "un", unitGrams: 50, grams: 100 });
    expect((await a.json("PUT", `/admin/recipes/${id}/ingredients/${ing.id}`, { qty: 3 })).status).toBe(200);
    expect((await a.json("PUT", `/admin/recipes/${id}/ingredients/${ing.id}`, { unitGrams: 60 })).status).toBe(200);
    r = (await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body;
    expect(r.ingredients[0]!.grams).toBe(180);
    // Voltar a gramas: o peso por unidade deixa de contar.
    expect((await a.json("PUT", `/admin/recipes/${id}/ingredients/${ing.id}`, { qty: 100, unit: "g" })).status).toBe(200);
    r = (await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body;
    expect(r.ingredients[0]).toMatchObject({ unit: "g", unitGrams: 0, grams: 100 });
  });

  it("não deixa mudar de país depois de haver ingredientes", async () => {
    const a = await admin();
    const id = await newRecipe(a, "PT");
    expect((await a.json("PUT", `/admin/recipes/${id}`, { country: "BR" })).status).toBe(200);
    const food = (await find(a, "BR", "arroz"))[0]!;
    await a.json("POST", `/admin/recipes/${id}/ingredients`, { code: food.code, qty: 100 });
    expect((await a.json("PUT", `/admin/recipes/${id}`, { country: "US" })).status).toBe(409);
  });
});

describe("receitas no painel: nutrientes, etiquetas, passos", () => {
  it("soma os nutrientes (total e por porção) com vitaminas e minerais; n/d quando a tabela não mede", async () => {
    const a = await admin();
    const id = await newRecipe(a, "GB", "Rice", 2);
    const rice = (await find(a, "GB", "rice"))[0]!;
    await a.json("POST", `/admin/recipes/${id}/ingredients`, { code: rice.code, qty: 300 });
    const r = (await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body;
    const n = r.nutrition;
    expect(n.energyKcal.total).toBeGreaterThan(0);
    expect(n.energyKcal.perServing).toBeCloseTo(n.energyKcal.total! / 2, 1);
    expect(n.vitaminCMg.total).not.toBeNull();
    expect(n.thiaminMg.total).not.toBeNull();
    expect(n.vitaminKUg.missing).toBeGreaterThanOrEqual(0);
    expect(r.ingredients[0]!.energyKcal).toBe(Math.round(n.energyKcal.total!));
  });

  it("etiquetas calculadas dos ingredientes, editáveis à mão", async () => {
    const a = await admin();
    const id = await newRecipe(a, "PT", "Omelete de queijo");
    const egg = (await find(a, "PT", "ovo")).find((f) => f.subject === "eggs");
    const cheese = (await find(a, "PT", "queijo"))[0]!;
    expect(egg).toBeTruthy();
    await a.json("POST", `/admin/recipes/${id}/ingredients`, { code: egg!.code, qty: 120 });
    await a.json("POST", `/admin/recipes/${id}/ingredients`, { code: cheese.code, qty: 40 });
    let r = (await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body;
    expect(r.tags.auto).toEqual(expect.arrayContaining(["egg", "lactose", "animal"]));
    expect(r.tags.final).toContain("lactose");
    await a.json("PUT", `/admin/recipes/${id}`, { tagsRemove: ["lactose"], tagsAdd: ["gluten", "nao-existe"] });
    r = (await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body;
    expect(r.tags.final).not.toContain("lactose");
    expect(r.tags.final).toContain("gluten");
    expect(r.tags.add).toEqual(["gluten"]);
  });

  it("passos: criar, editar, reordenar, apagar", async () => {
    const a = await admin();
    const id = await newRecipe(a, "PT");
    const ids: string[] = [];
    for (const text of ["Lavar", "Cozer", "Servir"]) ids.push((await a.json<{ id: string }>("POST", `/admin/recipes/${id}/steps`, { text })).body.id);
    expect((await a.json("POST", `/admin/recipes/${id}/steps`, { text: "  " })).status).toBe(400);
    expect((await a.json("PUT", `/admin/recipes/${id}/steps/${ids[1]}`, { text: "Cozer 20 min" })).status).toBe(200);
    expect((await a.json("PUT", `/admin/recipes/${id}/steps-order`, { ids: [ids[2], ids[0], ids[1]] })).status).toBe(200);
    expect((await a.json("PUT", `/admin/recipes/${id}/steps-order`, { ids: [ids[0]] })).status).toBe(400);
    let r = (await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body;
    expect(r.steps.map((s) => s.text)).toEqual(["Servir", "Lavar", "Cozer 20 min"]);
    expect((await a.json("DELETE", `/admin/recipes/${id}/steps/${ids[0]}`)).status).toBe(200);
    r = (await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body;
    expect(r.steps.map((s) => [s.position, s.text])).toEqual([[0, "Servir"], [1, "Cozer 20 min"]]);
    // Passo de outra receita não se mexe.
    const other = await newRecipe(a, "PT", "Outra");
    expect((await a.json("DELETE", `/admin/recipes/${other}/steps/${ids[1]}`)).status).toBe(404);
  });

  it("benefícios e substituições: listas separadas dos passos, com ordem própria", async () => {
    const a = await admin();
    const id = await newRecipe(a, "PT");
    const add = async (kind: string, text: string) => (await a.json<{ id: string }>("POST", `/admin/recipes/${id}/steps`, { text, kind })).body.id;
    await add("step", "Cozer");
    const b1 = await add("benefit", "Rico em fibra");
    const b2 = await add("benefit", "Pouca gordura");
    const s1 = await add("substitution", "Natas por iogurte");
    expect((await a.json("POST", `/admin/recipes/${id}/steps`, { text: "x", kind: "outra" })).status).toBe(400);
    let r = (await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body;
    expect(r.steps.map((s) => s.text)).toEqual(["Cozer"]);
    expect(r.benefits.map((s) => [s.position, s.text])).toEqual([[0, "Rico em fibra"], [1, "Pouca gordura"]]);
    expect(r.substitutions.map((s) => s.text)).toEqual(["Natas por iogurte"]);
    // A ordem só vale dentro da mesma lista.
    expect((await a.json("PUT", `/admin/recipes/${id}/steps-order`, { ids: [b2, b1] })).status).toBe(400);
    expect((await a.json("PUT", `/admin/recipes/${id}/steps-order`, { ids: [b2, b1], kind: "benefit" })).status).toBe(200);
    expect((await a.json("PUT", `/admin/recipes/${id}/steps/${s1}`, { text: "Natas por iogurte grego" })).status).toBe(200);
    expect((await a.json("DELETE", `/admin/recipes/${id}/steps/${b2}`)).status).toBe(200);
    r = (await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body;
    expect(r.benefits.map((s) => [s.position, s.text])).toEqual([[0, "Rico em fibra"]]);
    expect(r.substitutions.map((s) => s.text)).toEqual(["Natas por iogurte grego"]);
    expect(r.steps.map((s) => [s.position, s.text])).toEqual([[0, "Cozer"]]);
  });

  it("refeições: CRUD, escolher na receita, filtrar a lista e não apagar uma em uso", async () => {
    const a = await admin();
    const list = await a.json<{ meals: AdminCategory[] }>("GET", "/admin/recipe-meals");
    expect(list.body.meals.map((m) => m.slug)).toEqual(["breakfast", "lunch", "snack", "dinner", "dessert"]);
    const names = { "pt-PT": "Ceia", "pt-BR": "Ceia", "es-ES": "Cena tardía", "en-GB": "Supper", "en-US": "Supper" };
    const created = await a.json<{ id: string }>("POST", "/admin/recipe-meals", { slug: "supper", names });
    expect(created.status).toBe(200);
    expect((await a.json("POST", "/admin/recipe-meals", { slug: "supper", names })).status).toBe(409);
    expect((await a.json("POST", "/admin/recipe-meals", { slug: "x", names: { "pt-PT": "só um" } })).status).toBe(400);
    expect((await a.json("PUT", `/admin/recipe-meals/${created.body.id}`, { slug: "supper", names: { ...names, "pt-PT": "Ceia leve" } })).status).toBe(200);
    // Receita sem refeição por omissão; escolher, filtrar, limpar.
    const id = await newRecipe(a, "PT", "Papas de aveia");
    expect((await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body.mealId).toBe("");
    expect((await a.json("PUT", `/admin/recipes/${id}`, { mealId: "nao-existe" })).status).toBe(400);
    expect((await a.json("PUT", `/admin/recipes/${id}`, { mealId: "meal_breakfast" })).status).toBe(200);
    expect((await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body.mealId).toBe("meal_breakfast");
    const other = await newRecipe(a, "PT", "Bacalhau");
    const only = await a.json<{ recipes: { id: string; mealId: string }[] }>("GET", "/admin/recipes?meal=meal_breakfast");
    expect(only.body.recipes.map((r) => r.id)).toEqual([id]);
    expect(only.body.recipes[0]!.mealId).toBe("meal_breakfast");
    expect((await a.json("DELETE", `/admin/recipe-meals/meal_breakfast`)).status).toBe(409);
    expect((await a.json("PUT", `/admin/recipes/${id}`, { mealId: "" })).status).toBe(200);
    expect((await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body.mealId).toBe("");
    expect((await a.json("DELETE", `/admin/recipe-meals/${created.body.id}`)).status).toBe(200);
    // Criar já com refeição.
    const withMeal = await a.json<{ id: string }>("POST", "/admin/recipes", { country: "PT", categoryId: "cat_traditional", mealId: "meal_dinner", title: "Sopa", servings: 2 });
    expect((await a.json<AdminRecipe>("GET", `/admin/recipes/${withMeal.body.id}`)).body.mealId).toBe("meal_dinner");
    expect((await a.json("POST", "/admin/recipes", { country: "PT", categoryId: "cat_traditional", mealId: "xx", title: "Sopa", servings: 2 })).status).toBe(400);
    void other;
  });

  it("só publica receitas completas", async () => {
    const a = await admin();
    const id = await newRecipe(a, "PT");
    const bad = await a.json<{ error: string; problems: string[] }>("PUT", `/admin/recipes/${id}`, { status: "published" });
    expect(bad.status).toBe(422);
    expect(bad.body.problems).toEqual(expect.arrayContaining(["ingredients", "steps", "time"]));
    const food = (await find(a, "PT", "arroz"))[0]!;
    await a.json("POST", `/admin/recipes/${id}/ingredients`, { code: food.code, qty: 100 });
    await a.json("POST", `/admin/recipes/${id}/steps`, { text: "Cozer" });
    expect((await a.json("PUT", `/admin/recipes/${id}`, { status: "published", prepMin: 5, cookMin: 15, difficulty: 2 })).status).toBe(200);
    const list = await a.json<{ recipes: { id: string; status: string }[] }>("GET", "/admin/recipes?country=PT&status=published");
    expect(list.body.recipes.map((r) => r.id)).toEqual([id]);
    expect((await a.json("PUT", `/admin/recipes/${id}`, { difficulty: 9 })).status).toBe(400);
  });
});

describe("receitas no painel: foto e custo", () => {
  it("carrega ficheiro e recusa o que não é imagem", async () => {
    const a = await admin();
    const id = await newRecipe(a, "PT");
    const put = (bytes: Uint8Array, type: string) => a.b.req("PUT", `/admin/recipes/${id}/image`, undefined, { bytes, type });
    expect((await put(new Uint8Array([1, 2, 3]), "image/png")).status).toBe(415);
    expect((await put(png, "image/gif")).status).toBe(415);
    expect((await put(png, "image/png")).status).toBe(200);
    expect(a.ctx.photos.files.has(`recipe-db/${id}.png`)).toBe(true);
    const r = (await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body;
    expect(r.hasImage).toBe(true);
    const shown = await a.b.req("GET", `/admin/recipes/${id}/image`);
    expect(shown.status).toBe(200);
    expect(shown.headers.get("Cross-Origin-Resource-Policy")).toBe("cross-origin");
    expect((await a.json("DELETE", `/admin/recipes/${id}/image`)).status).toBe(200);
    expect(a.ctx.photos.files.has(`recipe-db/${id}.png`)).toBe(false);
  });

  it("IA falha: o painel recebe a causa técnica (sem chaves)", async () => {
    const failing = { model: "fake", generate: async () => { throw new Error("OpenAI imagens 403: organization must be verified (sk-proj-abc123)"); } };
    const a = await admin({ imageGen: failing });
    const id = await newRecipe(a, "PT");
    const food = (await find(a, "PT", "arroz"))[0]!;
    await a.json("POST", `/admin/recipes/${id}/ingredients`, { code: food.code, qty: 100 });
    const res = await a.json<{ error: string; detail: string }>("POST", `/admin/recipes/${id}/image/generate`, {});
    expect(res.status).toBe(502);
    expect(res.body.error).toBe("ai_failed");
    expect(res.body.detail).toContain("403");
    expect(res.body.detail).not.toContain("sk-proj");
  });

  it("etiquetas: as de origem não se apagam; as novas aplicam-se por palavras-chave e saem das receitas ao apagar", async () => {
    const a = await admin();
    const list = (await a.json<{ tags: { key: string; builtin: boolean; names: Record<string, string> }[] }>("GET", "/admin/recipe-tags")).body.tags;
    expect(list.filter((t) => t.builtin).map((t) => t.key)).toEqual(["lactose", "gluten", "egg", "fish", "seafood", "nuts", "peanut", "soy", "sesame", "celery", "mustard", "meat", "animal"]);
    expect((await a.json("DELETE", "/admin/recipe-tags/lactose")).status).toBe(409);
    const names = { "pt-PT": "Contém porco", "pt-BR": "Contém porco", "es-ES": "Contiene cerdo", "en-GB": "Contains pork", "en-US": "Contains pork" };
    expect((await a.json("POST", "/admin/recipe-tags", { key: "Porco!", names })).status).toBe(400);
    expect((await a.json("POST", "/admin/recipe-tags", { key: "lactose", names })).status).toBe(409);
    expect((await a.json("POST", "/admin/recipe-tags", { key: "pork", names, words: "porco, pork cerdo" })).status).toBe(200);
    const id = await newRecipe(a, "PT");
    const pork = (await find(a, "PT", "porco"))[0]!;
    await a.json("POST", `/admin/recipes/${id}/ingredients`, { code: pork.code, qty: 200 });
    let r = (await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body;
    expect(r.tags.auto).toContain("pork");
    expect(r.tags.catalog.some((t) => t.key === "pork")).toBe(true);
    // Juntada à mão e depois apagada a etiqueta: desaparece da receita.
    expect((await a.json("PUT", `/admin/recipes/${id}`, { tagsAdd: ["pork", "gluten"] })).status).toBe(200);
    expect((await a.json("PUT", "/admin/recipe-tags/pork", { names: { ...names, "pt-PT": "Tem porco" }, words: "porco" })).status).toBe(200);
    r = (await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body;
    expect(r.tags.catalog.find((t) => t.key === "pork")!.names["pt-PT"]).toBe("Tem porco");
    expect((await a.json("DELETE", "/admin/recipe-tags/pork")).status).toBe(200);
    r = (await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body;
    expect(r.tags.final).not.toContain("pork");
    expect(r.tags.add).toEqual(["gluten"]);
    expect((await a.json("PUT", "/admin/recipe-tags/pork", { names, words: "" })).status).toBe(404);
  });

  it("descrição, dentes/folhas nos ingredientes e temperos com medida (q.b. incluído)", async () => {
    const a = await admin();
    const id = await newRecipe(a, "PT");
    expect((await a.json("PUT", `/admin/recipes/${id}`, { description: "x".repeat(601) })).status).toBe(400);
    expect((await a.json("PUT", `/admin/recipes/${id}`, { description: "  Um prato leve para o verão.  " })).status).toBe(200);
    // Dente de alho: 3 dentes de 4 g = 12 g; q.b. não serve para ingredientes (sem gramas).
    const garlic = (await find(a, "PT", "alho"))[0]!;
    expect((await a.json("POST", `/admin/recipes/${id}/ingredients`, { code: garlic.code, qty: 3, unit: "clove" })).status).toBe(400);
    expect((await a.json("POST", `/admin/recipes/${id}/ingredients`, { code: garlic.code, qty: 1, unit: "qb" })).status).toBe(400);
    const ok = await a.json<{ grams: number }>("POST", `/admin/recipes/${id}/ingredients`, { code: garlic.code, qty: 3, unit: "clove", unitGrams: 4 });
    expect(ok.body.grams).toBe(12);
    // Temperos
    expect((await a.json("POST", `/admin/recipes/${id}/seasonings`, { name: "Sal", unit: "qb" })).status).toBe(200);
    expect((await a.json("POST", `/admin/recipes/${id}/seasonings`, { name: "Folhas de louro", qty: 2, unit: "leaf" })).status).toBe(200);
    expect((await a.json("POST", `/admin/recipes/${id}/seasonings`, { name: "Pimenta", unit: "tsp" })).status).toBe(400);
    expect((await a.json("POST", `/admin/recipes/${id}/seasonings`, { name: "", unit: "qb" })).status).toBe(400);
    let r = (await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body;
    expect(r.description).toBe("Um prato leve para o verão.");
    expect(r.seasonings.map((x) => [x.name, x.qty, x.unit])).toEqual([["Sal", 0, "qb"], ["Folhas de louro", 2, "leaf"]]);
    expect(r.imageBrief).toContain("Sal, Folhas de louro");
    // Temperos não entram nas contas: só o alho conta
    expect(r.ingredients).toHaveLength(1);
    const louro = r.seasonings[1]!;
    expect((await a.json("PUT", `/admin/recipes/${id}/seasonings/${louro.id}`, { qty: 3 })).status).toBe(200);
    expect((await a.json("PUT", `/admin/recipes/${id}/seasonings/${louro.id}`, { unit: "qb" })).status).toBe(200);
    expect((await a.json("DELETE", `/admin/recipes/${id}/seasonings/${r.seasonings[0]!.id}`)).status).toBe(200);
    r = (await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body;
    expect(r.seasonings).toHaveLength(1);
    expect(r.seasonings[0]).toMatchObject({ name: "Folhas de louro", qty: 0, unit: "qb" });
    expect((await a.json("DELETE", `/admin/recipes/${id}/seasonings/nao-existe`)).status).toBe(404);
  });

  it("supermercados: CRUD por país e preços só no supermercado escolhido (ou 'não encontro')", async () => {
    const a = await admin({ costEstimator: fakeCost({ missing: ["lidl.pt"] }) });
    const list = (await a.json<{ supermarkets: { id: string; country: string; name: string; domain: string }[] }>("GET", "/admin/supermarkets?country=PT")).body.supermarkets;
    expect(list.length).toBeGreaterThan(2);
    expect(list.every((x) => x.country === "PT")).toBe(true);
    // Criar: o endereço é limpo (sem https, www nem caminho); repetido no mesmo país é recusado.
    const made = await a.json<{ id: string }>("POST", "/admin/supermarkets", { country: "PT", name: "Minipreço", domain: "https://www.Minipreco.pt/loja?x=1" });
    expect(made.status).toBe(200);
    const all = (await a.json<{ supermarkets: { id: string; domain: string }[] }>("GET", "/admin/supermarkets?country=PT")).body.supermarkets;
    expect(all.find((x) => x.id === made.body.id)!.domain).toBe("minipreco.pt");
    expect((await a.json("POST", "/admin/supermarkets", { country: "PT", name: "Outro", domain: "minipreco.pt" })).status).toBe(409);
    expect((await a.json("POST", "/admin/supermarkets", { country: "PT", name: "X", domain: "sem ponto" })).status).toBe(400);
    expect((await a.json("PUT", `/admin/supermarkets/${made.body.id}`, { country: "PT", name: "Minipreço Lda", domain: "minipreco.pt" })).status).toBe(200);
    // Preço num supermercado
    const id = await newRecipe(a, "PT");
    const food = (await find(a, "PT", "arroz"))[0]!;
    await a.json("POST", `/admin/recipes/${id}/ingredients`, { code: food.code, qty: 300 });
    const pingo = list.find((x) => x.domain === "pingodoce.pt")!;
    expect((await a.json("POST", `/admin/recipes/${id}/cost`, { supermarketId: pingo.id })).status).toBe(200);
    let r = (await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body;
    expect(r.cost!.supermarket).toBe("Pingo Doce");
    expect(r.cost!.sources[0]!.url).toContain("pingodoce.pt");
    // Supermercado sem preços: erro próprio, e o custo anterior fica como estava
    const lidl = list.find((x) => x.domain === "lidl.pt")!;
    const nf = await a.json<{ error: string; supermarket: string }>("POST", `/admin/recipes/${id}/cost`, { supermarketId: lidl.id });
    expect(nf.status).toBe(422);
    expect(nf.body).toMatchObject({ error: "price_not_found", supermarket: "Lidl" });
    r = (await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body;
    expect(r.cost!.supermarket).toBe("Pingo Doce");
    // Supermercado de outro país é recusado; sem escolha = qualquer cadeia
    const uk = (await a.json<{ supermarkets: { id: string }[] }>("GET", "/admin/supermarkets?country=GB")).body.supermarkets[0]!;
    expect((await a.json("POST", `/admin/recipes/${id}/cost`, { supermarketId: uk.id })).status).toBe(400);
    expect((await a.json("POST", `/admin/recipes/${id}/cost`, {})).status).toBe(200);
    r = (await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body;
    expect(r.cost!.supermarket).toBeUndefined();
    expect((await a.json("DELETE", `/admin/supermarkets/${made.body.id}`)).status).toBe(200);
    expect((await a.json("DELETE", `/admin/supermarkets/${made.body.id}`)).status).toBe(404);
  });

  it("custo: corrigir a ligação de uma fonte ou tirá-la (tirar a linha tira o seu custo do total)", async () => {
    const a = await admin({ costEstimator: fakeCost() });
    const id = await newRecipe(a, "PT");
    const food = (await find(a, "PT", "arroz"))[0]!;
    await a.json("POST", `/admin/recipes/${id}/ingredients`, { code: food.code, qty: 300 });
    expect((await a.json("POST", `/admin/recipes/${id}/cost`)).status).toBe(200);
    expect((await a.json("PUT", `/admin/recipes/${id}/cost/sources/0`, { url: "http://inseguro.pt/x" })).status).toBe(400);
    expect((await a.json("PUT", `/admin/recipes/${id}/cost/sources/5`, { url: "https://www.pingodoce.pt/presunto" })).status).toBe(404);
    expect((await a.json("PUT", `/admin/recipes/${id}/cost/sources/0`, { url: "https://www.pingodoce.pt/presunto" })).status).toBe(200);
    let r = (await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body;
    expect(r.cost!.sources[0]!.url).toBe("https://www.pingodoce.pt/presunto");
    expect(r.cost!.minMinor).toBe(100);
    expect((await a.json("DELETE", `/admin/recipes/${id}/cost/sources/0`)).status).toBe(200);
    r = (await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body;
    expect(r.cost!.sources).toHaveLength(0);
    // Sem linhas não há soma para refazer: ficam os últimos totais.
    expect(r.cost!.maxMinor).toBe(150);
  });

  it("custo: mudar o supermercado de UM item refaz o total (soma das linhas) e diz quanto poupa", async () => {
    const a = await admin({ costEstimator: fakeCost({ missing: ["lidl.pt"] }) });
    const id = await newRecipe(a, "PT");
    for (const q of ["arroz", "alho"]) {
      const food = (await find(a, "PT", q))[0]!;
      await a.json("POST", `/admin/recipes/${id}/ingredients`, { code: food.code, qty: 200 });
    }
    expect((await a.json("POST", `/admin/recipes/${id}/cost`)).status).toBe(200);
    let r = (await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body;
    expect([r.cost!.minMinor, r.cost!.maxMinor]).toEqual([200, 300]);
    expect(r.cost!.sources.map((x) => x.grams)).toEqual([200, 200]);
    const stores = (await a.json<{ supermarkets: { id: string; name: string; domain: string }[] }>("GET", "/admin/supermarkets?country=PT")).body.supermarkets;
    const pingo = stores.find((x) => x.domain === "pingodoce.pt")!;
    const lidl = stores.find((x) => x.domain === "lidl.pt")!;
    // Item 0 passa para o Pingo Doce (preço de teste: 50 + 10 por letra do domínio).
    const ok = await a.json<{ before: { minMinor: number; maxMinor: number }; after: { minMinor: number; maxMinor: number } }>("POST", `/admin/recipes/${id}/cost/sources/0/reprice`, { supermarketId: pingo.id });
    expect(ok.status).toBe(200);
    expect(ok.body.before).toEqual({ minMinor: 200, maxMinor: 300 });
    const line0 = 50 + "pingodoce.pt".length * 10;
    expect(ok.body.after).toEqual({ minMinor: line0 + 100, maxMinor: line0 + 20 + 150 });
    r = (await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body;
    expect(r.cost!.sources[0]!.store).toBe("Pingo Doce");
    expect(r.cost!.sources[0]!.url).toContain("pingodoce.pt");
    expect(r.cost!.supermarket).toBeUndefined(); // lojas misturadas
    expect(r.cost!.minMinor).toBe(ok.body.after.minMinor);
    // Loja sem preço: 422 e nada muda.
    const nf = await a.json<{ error: string; supermarket: string }>("POST", `/admin/recipes/${id}/cost/sources/1/reprice`, { supermarketId: lidl.id });
    expect([nf.status, nf.body.error]).toEqual([422, "price_not_found"]);
    expect((await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body.cost!.minMinor).toBe(ok.body.after.minMinor);
    // Tirar uma linha tira o seu custo do total.
    await a.json("DELETE", `/admin/recipes/${id}/cost/sources/0`);
    expect((await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body.cost!.minMinor).toBe(100);
    // Loja de outro país e linha que não existe.
    const uk = (await a.json<{ supermarkets: { id: string }[] }>("GET", "/admin/supermarkets?country=GB")).body.supermarkets[0]!;
    expect((await a.json("POST", `/admin/recipes/${id}/cost/sources/0/reprice`, { supermarketId: uk.id })).status).toBe(400);
    expect((await a.json("POST", `/admin/recipes/${id}/cost/sources/9/reprice`, { supermarketId: pingo.id })).status).toBe(404);
  });

  it("IA: o pedido leva UMA porção (300 g de arroz para 2 = 150 g); só entra depois de aceite", async () => {
    const gen = fakeImages();
    const a = await admin({ imageGen: gen });
    const id = await newRecipe(a, "PT", "Arroz branco", 2);
    const food = (await find(a, "PT", "arroz"))[0]!;
    await a.json("POST", `/admin/recipes/${id}/ingredients`, { code: food.code, qty: 300 });
    const made = await a.json("POST", `/admin/recipes/${id}/image/generate`, {});
    expect(made.status).toBe(200);
    const prompt = gen.prompts[0]!;
    expect(prompt).toContain("150 g");
    expect(prompt).toContain("ONE individual serving");
    expect(prompt).toMatch(/transparent background/);
    expect(prompt).toMatch(/No table, no glasses, no cutlery/);
    let r = (await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body;
    expect(r.hasCandidate).toBe(true);
    expect(r.hasImage).toBe(false);
    expect((await a.json("POST", `/admin/recipes/${id}/image/accept`)).status).toBe(200);
    r = (await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body;
    expect(r.hasImage).toBe(true);
    expect(r.hasCandidate).toBe(false);
    // Com prompt do utilizador, substitui o estilo por defeito.
    await a.json("POST", `/admin/recipes/${id}/image/generate`, { prompt: "Prato fundo, com salsa por cima" });
    expect(gen.prompts[1]).toContain("Prato fundo, com salsa por cima");
    expect(gen.prompts[1]).not.toMatch(/transparent background/);
  });

  it("IA desligada (sem chave): 503; sem ingredientes: 422", async () => {
    const off = await admin({ imageGen: null, costEstimator: null });
    const id = await newRecipe(off, "PT");
    expect((await off.json("POST", `/admin/recipes/${id}/image/generate`, {})).status).toBe(503);
    expect((await off.json("POST", `/admin/recipes/${id}/cost`)).status).toBe(503);
    const on = await admin();
    const id2 = await newRecipe(on, "PT");
    expect((await on.json("POST", `/admin/recipes/${id2}/image/generate`, {})).status).toBe(422);
    expect((await on.json("POST", `/admin/recipes/${id2}/cost`)).status).toBe(422);
  });

  it("custo: guarda intervalo, moeda do país, fontes e data", async () => {
    const a = await admin();
    const id = await newRecipe(a, "BR", "Arroz", 2);
    const food = (await find(a, "BR", "arroz"))[0]!;
    await a.json("POST", `/admin/recipes/${id}/ingredients`, { code: food.code, qty: 300 });
    expect((await a.json("POST", `/admin/recipes/${id}/cost`)).status).toBe(200);
    const r = (await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body;
    expect(r.cost).toMatchObject({ minMinor: 100, maxMinor: 150, currency: "BRL" });
    expect(r.cost!.sources[0]!.url).toMatch(/^https:\/\//);
    expect(new Date(r.cost!.checkedAt).getTime()).toBeGreaterThan(Date.now() - 60_000);
    await a.json("DELETE", `/admin/recipes/${id}/cost`);
    expect((await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body.cost).toBeNull();
  });

  it("apagar a receita apaga ingredientes, passos e fotos", async () => {
    const a = await admin();
    const id = await newRecipe(a, "PT");
    const food = (await find(a, "PT", "arroz"))[0]!;
    await a.json("POST", `/admin/recipes/${id}/ingredients`, { code: food.code, qty: 100 });
    await a.json("POST", `/admin/recipes/${id}/steps`, { text: "Cozer" });
    await a.b.req("PUT", `/admin/recipes/${id}/image`, undefined, { bytes: png, type: "image/png" });
    expect((await a.json("DELETE", `/admin/recipes/${id}`)).status).toBe(200);
    expect((await a.json("GET", `/admin/recipes/${id}`)).status).toBe(404);
    expect(a.ctx.photos.files.size).toBe(0);
    const left = await a.ctx.client.query<{ n: number }>(`select (select count(*) from recipe_ingredient)::int + (select count(*) from recipe_step)::int as n`);
    expect(left.rows[0]!.n).toBe(0);
  });
});

describe("gravar tempos e dificuldade", () => {
  it("o formulário completo do editor grava e volta a ler igual", async () => {
    const a = await admin();
    const id = await newRecipe(a, "PT");
    const form = { country: "PT", categoryId: "cat_traditional", title: "Arroz", description: "Simples", servings: 3, difficulty: 4, prepMin: 20, cookMin: 35 };
    expect((await a.json("PUT", `/admin/recipes/${id}`, form)).status).toBe(200);
    const r = (await a.json<AdminRecipe>("GET", `/admin/recipes/${id}`)).body;
    expect([r.servings, r.difficulty, r.prepMin, r.cookMin]).toEqual([3, 4, 20, 35]);
  });
});
