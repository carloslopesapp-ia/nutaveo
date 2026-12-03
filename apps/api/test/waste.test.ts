/**
 * Módulo 7: desperdício alimentar.
 * A Ana aprende a aproveitar as cascas das batatas, e depois mostra o frigorífico e pede receitas
 * para não deitar comida fora e poupar na compra. Também confirmamos que a IA nunca recebe o perfil,
 * que a foto não fica guardada e que as contas batem certo com as tabelas oficiais.
 */
import { describe, expect, it } from "vitest";
import {
  WASTE_LIMITS,
  higherInScrap,
  ingredientDef,
  ingredientKeys,
  matchArticles,
  matchRecipes,
  recipeBySlug,
  recipes,
  wasteArticles,
  wasteCategories,
  type BillingState,
  type PantryItem,
  type WasteArticleSummary,
  type WasteArticleView,
  type WasteScanView,
} from "@nutaveo/domain";
import { locales, t, type MessageKey } from "@nutaveo/i18n";
import { loadWaste, type WasteContent } from "@nutaveo/i18n/waste";
import { loadRecipes } from "@nutaveo/i18n/recipes";
import { fakeProductVision, sampleSuggested, type PantryAnalysis } from "../src/vision/products";
import * as schema from "../src/db/schema";
import { linkFrom, setup } from "./helpers";

const ana = { name: "Ana", email: "ana@example.com", password: "uma-frase-segura-123", locale: "pt-PT" };

async function signedIn(opts: { country?: string; diet?: string | null; productVision?: ReturnType<typeof fakeProductVision> | null } = {}) {
  const ctx = await setup({ productVision: opts.productVision });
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

const item = (name: string, key: PantryItem["key"], over: Partial<PantryItem> = {}): PantryItem => ({ id: `i_${name}`, name, key, area: "fridge", qty: null, useSoon: false, ...over });

describe("os artigos de aproveitamento (dados)", () => {
  it("slugs únicos, todas as categorias usadas e quantidades válidas", () => {
    expect(new Set(wasteArticles.map((a) => a.slug)).size).toBe(wasteArticles.length);
    const used = new Set(wasteArticles.map((a) => a.category));
    expect(wasteCategories.filter((c) => !used.has(c))).toEqual([]);
    for (const a of wasteArticles) {
      expect(a.servings, a.slug).toBeGreaterThan(0);
      expect(a.keepDays, a.slug).toBeGreaterThan(0);
      expect(a.ingredients.length, a.slug).toBeGreaterThan(0);
      // a parte que se deita fora é um dos ingredientes
      expect(a.ingredients.map((l) => l.key), a.slug).toContain(a.scrap);
      for (const l of a.ingredients) {
        expect(l.grams, `${a.slug}/${l.key}`).toBeGreaterThan(0);
        expect(ingredientDef(l.key)).toBeDefined();
      }
      for (const r of a.relatedRecipes ?? []) expect(recipeBySlug(r), `${a.slug} -> ${r}`).toBeDefined();
    }
  });

  it("segurança alimentar: arroz e ovos têm prazo curto, e cascas secas duram mais", () => {
    const by = (s: string) => wasteArticles.find((a) => a.slug === s)!;
    expect(by("bolinhos-arroz-sobras").keepDays).toBeLessThanOrEqual(1);
    expect(by("bolinhos-arroz-sobras").extraHazards).toContain("bacillus-cereus");
    expect(by("rabanadas-pao-duro").keepDays).toBeLessThanOrEqual(2);
    expect(by("casca-limao-seca").keepDays).toBeGreaterThan(by("folhas-beterraba-salteadas").keepDays);
  });

  it("'tem mais' só quando as duas tabelas têm o valor e a diferença é clara", () => {
    expect(higherInScrap({ fiberG: 7.9, ironMg: 7, proteinG: 4 }, { fiberG: 2.1, ironMg: 0.3, proteinG: 4.1 })).toEqual(["fiberG", "ironMg"]);
    expect(higherInScrap({ fiberG: 0, calciumMg: 200 }, { fiberG: 1, calciumMg: null })).toEqual([]);
  });

  it("liga o que há em casa às receitas da Nutaveo e aos artigos", () => {
    const items = [item("Batatas", "potato", { useSoon: true }), item("Cebola", "onion"), item("Couve", "kale"), item("Pão", "bread")];
    const match = matchRecipes(items, recipes);
    // caldo verde: batata, couve, cebola + alho, azeite, chouriço, sal, água: faltam alho e chouriço
    const caldo = match.find((m) => m.slug === "caldo-verde")!;
    expect(caldo.missing.sort()).toEqual(["chorizo", "garlic"]);
    expect(matchRecipes([item("Batatas", "potato")], recipes)).toEqual([]);
    expect(matchRecipes([item("Queijo", null), item("Vinho", null)], recipes)).toEqual([]);
    expect(matchArticles(items).map((a) => a.slug)).toEqual(["croutons-pao-duro", "rabanadas-pao-duro", "cascas-batata-crocantes"].sort((a, b) => wasteArticles.findIndex((x) => x.slug === a) - wasteArticles.findIndex((x) => x.slug === b)));
  });
});

describe("o conteúdo dos artigos nos 5 idiomas", () => {
  const all = async () => Object.fromEntries(await Promise.all(locales.map(async (l) => [l, await loadWaste(l)]))) as Record<(typeof locales)[number], WasteContent>;
  const slugs = wasteArticles.map((a) => a.slug);

  it("tem os mesmos artigos, com o mesmo número de passos, em todos os idiomas", async () => {
    const all5 = await all();
    for (const l of locales) {
      expect(Object.keys(all5[l].articles).sort(), l).toEqual([...slugs].sort());
      for (const slug of slugs) expect(all5[l].articles[slug]!.steps.length, `${l}/${slug}`).toBe(all5["pt-PT"].articles[slug]!.steps.length);
    }
  });

  it("não há textos vazios, 3 a 6 passos, e as temperaturas usam {c:NNN}", async () => {
    const all5 = await all();
    for (const l of locales) for (const slug of slugs) {
      const x = all5[l].articles[slug]!;
      expect([x.title, x.scrap, x.description, x.keep, x.safety, ...x.steps].filter((s) => s.trim() === ""), `${l}/${slug}`).toEqual([]);
      expect(x.steps.length).toBeGreaterThanOrEqual(3);
      expect(x.steps.length).toBeLessThanOrEqual(6);
      expect(x.steps.join(" "), `${l}/${slug}`).not.toMatch(/\d\s?°|º\s?[CF]\b/);
    }
  });

  it("não traz doses, diagnósticos nem promessas de saúde (regra da Nutaveo)", async () => {
    const all5 = await all();
    const bad = /\b(\d+\s?(mg|µg|mcg)\b|dose|dosis|diagnos|prescri|cura |cure |tratamento|treatment|medicamento|medication|emagrec|weight loss|adelgaz|detox)/i;
    for (const l of locales) for (const slug of slugs) {
      const x = all5[l].articles[slug]!;
      expect(`${x.title} ${x.description} ${x.steps.join(" ")} ${x.keep} ${x.safety}`, `${l}/${slug}`).not.toMatch(bad);
    }
  });

  it("cada idioma usa a sua ortografia e os nomes dos ingredientes novos existem", async () => {
    const all5 = await all();
    const text = (l: (typeof locales)[number]) => JSON.stringify(all5[l]);
    expect(text("en-GB")).toMatch(/biscuits/);
    expect(text("en-GB")).toMatch(/mould/);
    expect(text("en-US")).toMatch(/cookies/);
    expect(text("en-US")).not.toMatch(/mould|biscuits|flavour/);
    expect(text("pt-BR")).toMatch(/geladeira/);
    expect(text("pt-PT")).not.toMatch(/geladeira/);
    expect(text("es-ES")).toMatch(/nevera/);
    for (const l of locales) {
      const names = (await loadRecipes(l)).ingredients;
      for (const key of ingredientKeys) expect(names[key], `${l}/${key}`).toBeTruthy();
    }
  });

  it("os textos da interface existem nos 5 idiomas", () => {
    const keys: MessageKey[] = ["waste.title", "waste.tab.articles", "waste.tab.pantry", "waste.photosNotKept", "waste.count.2", "waste.safetyTitle", "waste.notDoctor"];
    for (const l of locales) for (const k of keys) expect(t(l, k).trim(), `${l}/${k}`).not.toBe("");
    for (const l of locales) expect(t(l, "waste.notDoctor")).toMatch(/médico|doctor/);
  });
});

describe("a API dos artigos", () => {
  it("precisa de sessão; as imagens são públicas (e dão 404 enquanto não existirem)", async () => {
    const ctx = await setup();
    const b = ctx.browser();
    expect((await b.req("GET", "/me/waste/articles")).status).toBe(401);
    expect((await b.req("GET", "/me/waste/scans")).status).toBe(401);
    const res = await b.req("GET", "/waste/cascas-batata-crocantes/before");
    expect(res.status).toBe(404);
    expect(res.headers.get("Cross-Origin-Resource-Policy")).toBe("cross-origin");
    await ctx.photos.put("waste/cascas-batata-crocantes-after.webp", new Uint8Array([1, 2, 3]), "image/webp");
    const ok = await b.req("GET", "/waste/cascas-batata-crocantes/after");
    expect(ok.status).toBe(200);
    expect(ok.headers.get("Content-Type")).toBe("image/webp");
    expect((await b.req("GET", "/waste/nao-existe/after")).status).toBe(404);
    expect((await b.req("GET", "/waste/cascas-batata-crocantes/outra")).status).toBe(404);
  });

  it("lista os artigos e filtra por categoria", async () => {
    const ctx = await signedIn();
    const all = (await (await ctx.b.req("GET", "/me/waste/articles")).json()) as { articles: WasteArticleSummary[] };
    expect(all.articles).toHaveLength(wasteArticles.length);
    expect(all.articles.find((a) => a.slug === "cascas-batata-crocantes")!.energyKcal).toBeGreaterThan(50);
    const bread = (await (await ctx.b.req("GET", "/me/waste/articles?category=bread")).json()) as { articles: WasteArticleSummary[] };
    expect(bread.articles.map((a) => a.slug).sort()).toEqual(["croutons-pao-duro", "rabanadas-pao-duro"]);
  });

  it("a casca de batata tem mais fibra e ferro do que a polpa (contas das tabelas, não escritas à mão)", async () => {
    const ctx = await signedIn();
    const v = (await (await ctx.b.req("GET", "/me/waste/articles/cascas-batata-crocantes")).json()) as WasteArticleView;
    expect(v.ingredients[0]).toMatchObject({ key: "potato_skin", source: "usda" });
    expect(v.compare).not.toBeNull();
    expect(v.compare!.scrap.name).toMatch(/skin/i);
    expect(v.compare!.higher).toEqual(expect.arrayContaining(["fiberG", "ironMg"]));
    expect(v.compare!.scrap.per100g.fiberG).toBeGreaterThan(v.compare!.whole.per100g.fiberG as number);
    expect(v.keepDays).toBe(2);
    expect(v.hazards).toContain("temperaturas");
    expect(v.relatedRecipes).toContain("caldo-verde");
    expect((await ctx.b.req("GET", "/me/waste/articles/nada")).status).toBe(404);
  });

  it("artigos sem linha na tabela para a parte que se deita fora não inventam comparação", async () => {
    const ctx = await signedIn();
    const v = (await (await ctx.b.req("GET", "/me/waste/articles/croutons-pao-duro")).json()) as WasteArticleView;
    expect(v.compare).toBeNull();
    expect(v.perServing.energyKcal).toBeGreaterThan(50);
  });

  it("avisa de alergias só com consentimento de saúde, e nunca as devolve", async () => {
    const ctx = await signedIn();
    let list = ((await (await ctx.b.req("GET", "/me/waste/articles")).json()) as { articles: WasteArticleSummary[] }).articles;
    expect(list.every((a) => a.conflicts.length === 0)).toBe(true);
    await ctx.b.req("POST", "/me/consents", { type: "health_data", granted: true });
    await ctx.b.req("PUT", "/me/health", { conditions: ["celiac_disease"], allergies: ["eggs"] });
    list = ((await (await ctx.b.req("GET", "/me/waste/articles")).json()) as { articles: WasteArticleSummary[] }).articles;
    expect(list.find((a) => a.slug === "croutons-pao-duro")!.conflicts).toEqual(["gluten"]);
    expect(list.find((a) => a.slug === "rabanadas-pao-duro")!.conflicts).toEqual(["gluten", "eggs"]);
    expect(list.find((a) => a.slug === "cascas-batata-crocantes")!.conflicts).toEqual([]);
  });
});

describe("o frigorífico e a despensa por foto", () => {
  const billingOf = async (ctx: Awaited<ReturnType<typeof signedIn>>) => (await (await ctx.b.req("GET", "/me/billing")).json()) as BillingState;

  it("uma foto dá a lista, o que já dá para cozinhar e os artigos; gasta uma leitura da demo; a foto não fica guardada", async () => {
    const ctx = await signedIn();
    const r = await ctx.b.upload("/me/waste/scans?area=fridge");
    expect(r.status).toBe(201);
    const scan = (await r.json()) as WasteScanView;
    expect(scan.items.map((i) => i.name)).toContain("Batatas");
    expect(scan.items.every((i) => i.area === "fridge")).toBe(true);
    expect(scan.photos).toBe(1);
    expect(scan.suggestions).toBeNull();
    expect(scan.articles.map((a) => a.slug)).toContain("cascas-batata-crocantes");
    expect(scan.articles.map((a) => a.slug)).toContain("molho-tomates-moles");
    expect((await billingOf(ctx)).demo.product.used).toBe(1);
    // nada de fotos no armazenamento
    expect(await ctx.photos.get(`waste/${scan.id}`)).toBeNull();
    expect(JSON.stringify(await ctx.db.select().from(schema.wasteScan))).not.toMatch(/\[255,216/);
  });

  it("a segunda foto (despensa) junta-se à leitura sem gastar outra e sem repetir itens", async () => {
    const pantry: PantryAnalysis = { isFood: true, items: [{ name: "batatas", key: "potato", qty: null, useSoon: true }, { name: "Arroz cozido", key: "rice_cooked", qty: "1 tigela", useSoon: true }] };
    const vision = fakeProductVision();
    const ctx = await signedIn({ productVision: vision });
    const first = (await (await ctx.b.upload("/me/waste/scans?area=fridge")).json()) as WasteScanView;
    vision.pantry = async () => pantry;
    const r = await ctx.b.upload(`/me/waste/scans?area=pantry&scan=${first.id}`);
    expect(r.status).toBe(200);
    const merged = (await r.json()) as WasteScanView;
    expect(merged.photos).toBe(2);
    expect(merged.items.filter((i) => i.name.toLowerCase() === "batatas")).toHaveLength(1);
    expect(merged.items.find((i) => i.name === "Batatas")!.useSoon).toBe(true);
    expect(merged.items.find((i) => i.name === "Arroz cozido")!.area).toBe("pantry");
    expect(merged.articles.map((a) => a.slug)).toContain("bolinhos-arroz-sobras");
    expect((await billingOf(ctx)).demo.product.used).toBe(1);
    // limite de fotos por leitura
    await ctx.b.upload(`/me/waste/scans?area=pantry&scan=${first.id}`);
    await ctx.b.upload(`/me/waste/scans?area=pantry&scan=${first.id}`);
    expect((await ctx.b.upload(`/me/waste/scans?area=pantry&scan=${first.id}`)).status).toBe(409);
  });

  it("sem comida na foto não guarda nada e não gasta a demo", async () => {
    const ctx = await signedIn({ productVision: fakeProductVision({ pantry: () => ({ isFood: false, items: [] }) }) });
    const r = await ctx.b.upload("/me/waste/scans?area=pantry");
    expect(r.status).toBe(422);
    expect(await r.json()).toEqual({ error: "not_food" });
    expect((await billingOf(ctx)).demo.product.used).toBe(0);
    expect(await ctx.db.select().from(schema.wasteScan)).toHaveLength(0);
  });

  it("recusa fotos inválidas, áreas inválidas, e a IA indisponível", async () => {
    const ctx = await signedIn();
    expect((await ctx.b.req("POST", "/me/waste/scans?area=fridge", undefined, { bytes: new Uint8Array([1]), type: "text/plain" })).status).toBe(415);
    expect((await ctx.b.upload("/me/waste/scans?area=garagem")).status).toBe(400);
    expect((await ctx.b.upload("/me/waste/scans?area=fridge&scan=wst_nada")).status).toBe(404);
    const off = await signedIn({ productVision: null });
    expect((await off.b.upload("/me/waste/scans")).status).toBe(503);
  });

  it("a demo fecha ao fim das leituras de produtos", async () => {
    const ctx = await signedIn();
    for (let i = 0; i < 16; i++) expect((await ctx.b.upload("/me/waste/scans")).status).toBe(201);
    expect((await ctx.b.upload("/me/waste/scans")).status).toBe(402);
    // só ficam as últimas leituras
    expect(await ctx.db.select().from(schema.wasteScan)).toHaveLength(WASTE_LIMITS.maxScans);
  });

  it("a pessoa corrige a lista: tira, junta, marca 'usar primeiro'", async () => {
    const ctx = await signedIn();
    const scan = (await (await ctx.b.upload("/me/waste/scans")).json()) as WasteScanView;
    const kept = scan.items.filter((i) => i.name !== "Queijo curado").map((i) => ({ id: i.id, name: i.name, useSoon: i.name === "Cebola" }));
    const r = await ctx.b.req("PUT", `/me/waste/scans/${scan.id}/items`, { items: [...kept, { name: "  Couve   galega ", qty: "1 molho" }, { name: "couve galega" }] });
    expect(r.status).toBe(200);
    const next = (await r.json()) as WasteScanView;
    expect(next.items.map((i) => i.name)).not.toContain("Queijo curado");
    expect(next.items.find((i) => i.name === "Couve galega")).toMatchObject({ key: null, qty: "1 molho", useSoon: false });
    expect(next.items.filter((i) => i.name.toLowerCase() === "couve galega")).toHaveLength(1);
    expect(next.items.find((i) => i.name === "Cebola")!.useSoon).toBe(true);
    // o tipo de alimento lido pela IA mantém-se se o nome não mudou
    expect(next.items.find((i) => i.name === "Batatas")!.key).toBe("potato");
    expect((await ctx.b.req("PUT", `/me/waste/scans/${scan.id}/items`, { items: [{ name: "" }] })).status).toBe(400);
    expect((await ctx.b.req("PUT", `/me/waste/scans/${scan.id}/items`, { items: [{ name: "Ovos", key: "nao_existe" }] })).status).toBe(400);
    expect((await ctx.b.req("PUT", "/me/waste/scans/wst_nada/items", { items: [] })).status).toBe(404);
  });

  it("dá para começar sem foto, só com o que a pessoa escreve, sem gastar a demo", async () => {
    const ctx = await signedIn();
    const r = await ctx.b.req("POST", "/me/waste/scans/manual", { items: [{ name: "  Ovos " }, { name: "Arroz cozido", qty: "2 chávenas" }, { name: "ovos" }] });
    expect(r.status).toBe(201);
    const scan = (await r.json()) as WasteScanView;
    expect(scan.photos).toBe(0);
    expect(scan.items.map((i) => i.name)).toEqual(["Ovos", "Arroz cozido"]);
    expect((await ctx.b.req("POST", "/me/waste/scans/manual", { items: [] })).status).toBe(400);
    expect((await ctx.b.req("GET", "/me/waste/scans")).status).toBe(200);
  });

  it("pede 1, 2 ou 3 receitas; só a lista de alimentos vai para a IA, nunca o perfil", async () => {
    const vision = fakeProductVision();
    const ctx = await signedIn({ productVision: vision, diet: "vegan" });
    await ctx.b.req("POST", "/me/consents", { type: "health_data", granted: true });
    await ctx.b.req("PUT", "/me/health", { conditions: ["diabetes_type2"], allergies: ["eggs"] });
    const scan = (await (await ctx.b.upload("/me/waste/scans")).json()) as WasteScanView;
    for (const n of [1, 2, 3]) {
      const r = await ctx.b.req("POST", `/me/waste/scans/${scan.id}/recipes`, { count: n });
      expect(r.status).toBe(200);
      const v = (await r.json()) as WasteScanView;
      expect(v.suggestions!.recipes).toHaveLength(n);
    }
    // o que a IA recebeu: nomes, quantidades e prioridade; os "usar primeiro" vêm à frente
    const input = vision.lastSuggestInput!;
    expect(input[0]!.useSoon).toBe(true);
    expect(Object.keys(input[0]!).sort()).toEqual(["name", "qty", "useSoon"]);
    expect(JSON.stringify(input)).not.toMatch(/diabet|eggs|vegan|ana@/i);

    const v = (await (await ctx.b.req("GET", `/me/waste/scans/${scan.id}`)).json()) as WasteScanView;
    const rec = v.suggestions!.recipes[0]!;
    // falta o manjericão, o resto já existe na lista ou é básico
    expect(rec.ingredients.filter((i) => !i.have).map((i) => i.name)).toEqual(["Manjericão fresco"]);
    expect(rec.ingredients.find((i) => i.name === "Azeite")!.have).toBe(true);
    // valores pelas tabelas, parciais por causa do manjericão
    expect(rec.partial).toBe(true);
    expect(rec.perServing!.energyKcal).toBeGreaterThan(50);
    // avisos do perfil calculados na API
    expect(rec.allergens).toContain("eggs");
    expect(rec.conflicts).toEqual(["eggs"]);
    expect(rec.dietConflict).toBe(true);
    expect(rec.steps.at(-1)).toContain("{c:75}");
    expect(JSON.stringify(v)).not.toContain("diabetes_type2");
  });

  it("recusa contagens inválidas, lista vazia e a IA a falhar", async () => {
    const ctx = await signedIn();
    const scan = (await (await ctx.b.upload("/me/waste/scans")).json()) as WasteScanView;
    for (const count of [0, 4, 1.5, "2"]) expect((await ctx.b.req("POST", `/me/waste/scans/${scan.id}/recipes`, { count })).status).toBe(400);
    expect((await ctx.b.req("POST", "/me/waste/scans/wst_nada/recipes", { count: 1 })).status).toBe(404);
    await ctx.b.req("PUT", `/me/waste/scans/${scan.id}/items`, { items: [] });
    expect((await ctx.b.req("POST", `/me/waste/scans/${scan.id}/recipes`, { count: 1 })).status).toBe(422);

    const broken = await signedIn({ productVision: fakeProductVision({ suggest: () => { throw new Error("falhou"); } }) });
    const s2 = (await (await broken.b.upload("/me/waste/scans")).json()) as WasteScanView;
    expect((await broken.b.req("POST", `/me/waste/scans/${s2.id}/recipes`, { count: 2 })).status).toBe(502);
    expect((await broken.b.req("GET", `/me/waste/scans/${s2.id}`).then((r) => r.json()) as WasteScanView).suggestions).toBeNull();
  });

  it("limita os pedidos de receitas por leitura (travão contra abusos)", async () => {
    const ctx = await signedIn();
    const scan = (await (await ctx.b.upload("/me/waste/scans")).json()) as WasteScanView;
    for (let i = 0; i < 10; i++) expect((await ctx.b.req("POST", `/me/waste/scans/${scan.id}/recipes`, { count: 1 })).status).toBe(200);
    expect((await ctx.b.req("POST", `/me/waste/scans/${scan.id}/recipes`, { count: 1 })).status).toBe(429);
  });

  it("a receita proposta com uma comida desconhecida não inventa nutrientes", () => {
    const rs = sampleSuggested([{ name: "Ovos", qty: null, useSoon: false }], 1);
    expect(rs[0]!.ingredients.some((i) => i.key === null)).toBe(true);
  });

  it("é privada de cada pessoa, vai na exportação RGPD e apaga-se com a conta", async () => {
    const ctx = await signedIn();
    const scan = (await (await ctx.b.upload("/me/waste/scans")).json()) as WasteScanView;
    await ctx.b.req("POST", `/me/waste/scans/${scan.id}/recipes`, { count: 1 });
    const other = ctx.browser();
    await other.req("POST", "/auth/sign-up/email", { ...ana, email: "rui@example.com", name: "Rui" });
    await other.req("GET", new URL(linkFrom(ctx.outbox.at(-1)!)).pathname + new URL(linkFrom(ctx.outbox.at(-1)!)).search);
    expect((await other.req("GET", `/me/waste/scans/${scan.id}`)).status).toBe(404);
    expect((await other.req("DELETE", `/me/waste/scans/${scan.id}`)).status).toBe(404);

    const exp = (await (await ctx.b.req("GET", "/me/export")).json()) as { wasteScans: { id: string; items: { name: string }[]; suggestions: { recipes: unknown[] } }[] };
    expect(exp.wasteScans).toHaveLength(1);
    expect(exp.wasteScans[0]!.items.map((i) => i.name)).toContain("Batatas");
    expect(exp.wasteScans[0]!.suggestions.recipes).toHaveLength(1);

    const list = (await (await ctx.b.req("GET", "/me/waste/scans")).json()) as { id: string; items: number; recipes: number }[];
    expect(list).toMatchObject([{ id: scan.id, recipes: 1 }]);
    expect((await ctx.b.req("DELETE", `/me/waste/scans/${scan.id}`)).status).toBe(200);
    expect(await ctx.db.select().from(schema.wasteScan)).toHaveLength(0);
    await ctx.b.upload("/me/waste/scans");
    expect((await ctx.b.req("DELETE", "/me", { confirm: "DELETE" })).status).toBe(200);
    expect(await ctx.db.select().from(schema.wasteScan)).toHaveLength(0);
  });
});
