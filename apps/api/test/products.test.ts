/**
 * Módulo 4: a Ana vai ao supermercado.
 * Fotografa uma sardinha e um carapau (frescos), lê o código de barras de umas bolachas,
 * fotografa a validade, guarda o azeite nos interesses e faz a lista de compras.
 */
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  DEMO_LIMITS,
  compareNutrients,
  expiryStatus,
  foodTablesFor,
  fillNutrientGaps,
  emptyNutrients,
  trafficLights,
  type BillingState,
  type InterestItem,
  type Nutrients,
  type ProductReadingSummary,
  type ProductReadingView,
  type ShoppingItem,
  type Supermarket,
} from "@nutaveo/domain";
import { additivesFor, eCodesInText, findAdditive } from "@nutaveo/domain/additives";
import * as schema from "../src/db/schema";
import type { Db } from "../src/db/client";
import { barcodeFromQr, fromOff, isValidBarcode, memoryCatalog, type CatalogProduct } from "../src/catalog/openfoodfacts";
import { fakeProductVision, sampleSardine, type ProductVision } from "../src/vision/products";
import { expireOldProductPhotos } from "../src/services/products";
import { linkFrom, setup } from "./helpers";

const ana = { name: "Ana", email: "ana@example.com", password: "uma-frase-segura-123", locale: "pt-PT" };

const n = (o: Partial<Nutrients>): Nutrients => ({
  energyKcal: 0, proteinG: 0, carbsG: 0, sugarsG: 0, fatG: 0, saturatedFatG: 0, fiberG: 0, saltG: 0, calciumMg: 0, ironMg: 0, potassiumMg: 0, magnesiumMg: 0, ...o,
});

const sardineCofid = n({ energyKcal: 165, proteinG: 20.6, fatG: 9.2, saturatedFatG: 2.4, saltG: 0.3, calciumMg: 49 });
const mackerelUsda = n({ energyKcal: 114, proteinG: 19.4, fatG: 3.5, saturatedFatG: 1, saltG: 0.2, calciumMg: 30 });

const cookies: CatalogProduct = {
  barcode: "5601234567892",
  name: "Bolachas Maria",
  brand: "Exemplo",
  quantity: "200 g",
  isDrink: false,
  per100g: n({ energyKcal: 440, proteinG: 7, carbsG: 74, sugarsG: 23, fatG: 12, saturatedFatG: 5.5, fiberG: 2.5, saltG: 0.9 }),
  ingredients: "Farinha de trigo, açúcar, óleo vegetal, levedantes (E503, E500), sal, emulsionante (E322).",
  allergens: ["gluten", "soy"],
  additives: ["E503", "E500", "E322", "E129"],
  nutriScore: "d",
};

async function signedIn(opts: { productVision?: ProductVision | null; country?: string; diet?: string | null } = {}) {
  const ctx = await setup({ productVision: opts.productVision, catalog: memoryCatalog([cookies, { ...cookies, barcode: "4006381333931", per100g: null }]) });
  const b = ctx.browser();
  await b.req("POST", "/auth/sign-up/email", ana);
  const url = new URL(linkFrom(ctx.outbox.at(-1)!));
  await b.req("GET", url.pathname + url.search);
  await b.req("POST", "/me/consents", { type: "terms", granted: true });
  await b.req("PUT", "/me/profile", {
    displayName: "Ana", birthYear: 1970, sex: null, country: opts.country ?? "PT", heightCm: null, weightKg: null, activityLevel: null, diet: opts.diet ?? null,
  });
  const me = (await (await b.req("GET", "/me")).json()) as { user: { id: string } };
  const db = ctx.db as unknown as Db;
  // Os testes usam só estas linhas (não as tabelas reais que a migração 0004 carrega).
  await db.delete(schema.foodComposition);
  await db.insert(schema.foodComposition).values([
    { source: "cofid", code: "16-123", name: "Sardines, raw", per100g: JSON.stringify(sardineCofid) },
    { source: "cofid", code: "16-124", name: "Sardines, canned in oil, drained", per100g: JSON.stringify(n({ energyKcal: 220 })) },
    { source: "usda", code: "15051", name: "Fish, mackerel, jack, raw", per100g: JSON.stringify(mackerelUsda) },
    { source: "insa", code: "885", name: "Sardinha meio gorda crua", per100g: JSON.stringify(n({ energyKcal: 158, proteinG: 18.9, fatG: 9.1 })) },
    { source: "bedca", code: "B001", name: "Sardina cruda", per100g: JSON.stringify(n({ energyKcal: 1 })) },
    { source: "taco", code: "182", name: "Banana, prata, crua", per100g: JSON.stringify({ ...n({ energyKcal: 98, carbsG: 26 }), sugarsG: null }) },
  ]);
  return { ...ctx, b, userId: me.user.id, db };
}

describe("frescos", () => {
  it("em Portugal usa a tabela do INSA (com a fonte)", async () => {
    const ctx = await signedIn();
    const v = (await (await ctx.b.upload("/me/products/fresh")).json()) as ProductReadingView;
    expect(v).toMatchObject({ source: "insa", foodCode: "885", detail: "Sardinha meio gorda crua" });
    expect(v.per100.energyKcal).toBe(158);
  });

  it("no Brasil usa a TACO e completa os açúcares (que a TACO não tem) com a estimativa da IA", async () => {
    const vision = fakeProductVision({
      fresh: () => ({ ...sampleSardine, name: "Banana", searchTerms: ["banana, raw", "banana crua"], allergens: [], estimatePer100g: { ...sampleSardine.estimatePer100g, sugarsG: 12 } }),
    });
    const ctx = await signedIn({ productVision: vision, country: "BR" });
    const v = (await (await ctx.b.upload("/me/products/fresh")).json()) as ProductReadingView;
    expect(v).toMatchObject({ source: "taco", foodCode: "182" });
    expect(v.per100.energyKcal).toBe(98);
    expect(v.per100.sugarsG).toBe(12);
  });

  it("lê a sardinha e usa a tabela oficial (CoFID no Reino Unido), não a enlatada", async () => {
    const ctx = await signedIn({ country: "GB" });
    const res = await ctx.b.upload("/me/products/fresh");
    expect(res.status).toBe(201);
    const v = (await res.json()) as ProductReadingView;
    expect(v).toMatchObject({ kind: "fresh", name: "Sardinha", source: "cofid", foodCode: "16-123", detail: "Sardines, raw", hasPhoto: true });
    expect(v.per100.energyKcal).toBe(165);
    expect(v.allergens).toEqual(["fish"]);
    const billing = (await (await ctx.b.req("GET", "/me/billing")).json()) as BillingState;
    expect(billing.demo.product.used).toBe(1);
  });

  it("sem correspondência na tabela usa a estimativa da IA e diz que é estimada", async () => {
    const vision = fakeProductVision({ fresh: () => ({ ...sampleSardine, name: "Pitaia", searchTerms: ["dragon fruit"] }) });
    const ctx = await signedIn({ productVision: vision });
    const v = (await (await ctx.b.upload("/me/products/fresh")).json()) as ProductReadingView;
    expect(v.source).toBe("estimate");
    expect(v.foodCode).toBeNull();
  });

  it("compara sardinha e carapau lado a lado e deixa trocar o alimento ('Não é isto?')", async () => {
    const vision = fakeProductVision();
    const ctx = await signedIn({ productVision: vision, country: "GB" });
    const a = (await (await ctx.b.upload("/me/products/fresh")).json()) as ProductReadingView;
    const foods = (await (await ctx.b.req("GET", "/me/products/foods?q=mackerel")).json()) as { source: string; code: string }[];
    expect(foods[0]).toMatchObject({ source: "usda", code: "15051" });
    const b = (await (await ctx.b.upload("/me/products/fresh")).json()) as ProductReadingView;
    const changed = (await (await ctx.b.req("PATCH", `/me/products/${b.id}`, { food: { source: "usda", code: "15051" } })).json()) as ProductReadingView;
    expect(changed).toMatchObject({ source: "usda", detail: "Fish, mackerel, jack, raw" });
    const rows = compareNutrients(a.per100, changed.per100);
    expect(rows.find((r) => r.key === "fatG")!.more).toBe("a");
    expect(rows.find((r) => r.key === "proteinG")!.more).toBe("a");
    // Tabela sem autorização (BEDCA) não pode ser escolhida.
    expect((await ctx.b.req("PATCH", `/me/products/${b.id}`, { food: { source: "bedca", code: "B001" } })).status).toBe(400);
  });

  it("foto que não é comida não gasta leitura; sem chave da IA responde indisponível", async () => {
    const ctx = await signedIn({ productVision: fakeProductVision({ fresh: () => ({ ...sampleSardine, isFood: false }) }) });
    expect((await ctx.b.upload("/me/products/fresh")).status).toBe(422);
    expect(((await (await ctx.b.req("GET", "/me/billing")).json()) as BillingState).demo.product.used).toBe(0);
    const off = await signedIn({ productVision: null });
    expect((await off.b.upload("/me/products/fresh")).status).toBe(503);
  });
});

describe("embalados", () => {
  it("código de barras conhecido: nutrientes, semáforo, aditivos com alerta, sem IA", async () => {
    const vision = fakeProductVision();
    const ctx = await signedIn({ productVision: vision });
    const res = await ctx.b.req("POST", "/me/products/barcode", { code: "5601234567892" });
    expect(res.status).toBe(201);
    const v = (await res.json()) as ProductReadingView;
    expect(v).toMatchObject({ kind: "packaged", source: "off", name: "Bolachas Maria", nutriScore: "d", hasPhoto: false });
    expect(v.lights).toEqual({ fatG: "medium", saturatedFatG: "high", sugarsG: "high", saltG: "medium" });
    const e129 = v.additives.find((a) => a.code === "E129")!;
    expect(e129).toMatchObject({ caution: true, whoShouldAvoid: expect.stringContaining("Crianças") });
    expect(v.advice.map((a) => a.code)).toContain("additive_caution");
    expect(v.advice.map((a) => a.code)).toContain("light_high");
    expect(vision.calls).toBe(0);
  });

  it("QR GS1 Digital Link traz o código de barras; QR só com site pede outra forma", async () => {
    const ctx = await signedIn();
    expect((await ctx.b.req("POST", "/me/products/barcode", { code: "https://id.exemplo.pt/01/05601234567892/10/L123" })).status).toBe(201);
    expect((await ctx.b.req("POST", "/me/products/barcode", { code: "https://www.marca.pt/promo" })).status).toBe(422);
    expect((await ctx.b.req("POST", "/me/products/barcode", { code: "5601234567891" })).status).toBe(400);
  });

  it("código desconhecido ou sem tabela: 404 e não gasta (a app pede a foto do rótulo)", async () => {
    const ctx = await signedIn();
    const r1 = await ctx.b.req("POST", "/me/products/barcode", { code: "96385074" });
    expect(r1.status).toBe(404);
    expect(await r1.json()).toMatchObject({ error: "barcode_not_found", barcode: "96385074" });
    const r2 = await ctx.b.req("POST", "/me/products/barcode", { code: "4006381333931" });
    expect(await r2.json()).toMatchObject({ error: "barcode_no_nutrition" });
    expect(((await (await ctx.b.req("GET", "/me/billing")).json()) as BillingState).demo.product.used).toBe(0);
  });

  it("foto do rótulo: a IA lê a tabela e os aditivos; guarda o código de barras pedido", async () => {
    const ctx = await signedIn({ diet: "vegan" });
    const v = (await (await ctx.b.upload("/me/products/label?barcode=96385074")).json()) as ProductReadingView;
    expect(v).toMatchObject({ source: "label", barcode: "96385074", hasPhoto: true });
    expect(v.additives.map((a) => a.code).sort()).toEqual(["E150D", "E322", "E500"]);
    // Vegana: E322 (lecitina) pode vir de ovo → informação sobre a dieta.
    expect(v.advice.some((a) => a.code === "additive_diet")).toBe(true);
  });

  it("validade: a IA lê a data, não gasta leitura, e a pessoa pode corrigir", async () => {
    const ctx = await signedIn();
    const v = (await (await ctx.b.req("POST", "/me/products/barcode", { code: "5601234567892" })).json()) as ProductReadingView;
    const withDate = (await (await ctx.b.upload(`/me/products/${v.id}/expiry?today=2026-12-02`)).json()) as ProductReadingView;
    expect(withDate.expiry).toEqual({ date: "2026-12-14", kind: "best_before" });
    expect(expiryStatus(withDate.expiry!.date, "2026-12-02")).toEqual({ daysLeft: 12, state: "ok" });
    const fixed = (await (await ctx.b.req("PATCH", `/me/products/${v.id}`, { expiry: { date: "2026-12-01", kind: "use_by" } })).json()) as ProductReadingView;
    expect(expiryStatus(fixed.expiry!.date, "2026-12-02").state).toBe("expired");
    expect((await ctx.b.req("PATCH", `/me/products/${v.id}`, { expiry: { date: "2026-02-30", kind: "use_by" } })).status).toBe(400);
    expect(((await (await ctx.b.req("GET", "/me/billing")).json()) as BillingState).demo.product.used).toBe(1);
  });

  it("demo: 16 produtos e depois fecha", async () => {
    const ctx = await signedIn();
    for (let i = 0; i < DEMO_LIMITS.product; i++) expect((await ctx.b.req("POST", "/me/products/barcode", { code: "5601234567892" })).status).toBe(201);
    expect((await ctx.b.req("POST", "/me/products/barcode", { code: "5601234567892" })).status).toBe(402);
    expect((await ctx.b.upload("/me/products/fresh")).status).toBe(402);
    const list = (await (await ctx.b.req("GET", "/me/products?kind=packaged")).json()) as ProductReadingSummary[];
    expect(list).toHaveLength(16);
  });

  it("apagar o histórico de pratos não apaga fotos do supermercado; fotos de leituras expiram aos 30 dias", async () => {
    const ctx = await signedIn();
    const v = (await (await ctx.b.upload("/me/products/fresh")).json()) as ProductReadingView;
    await ctx.b.req("DELETE", "/me/plates");
    expect(ctx.photos.files.size).toBe(1);
    await ctx.db.update(schema.productReading).set({ createdAt: new Date(Date.now() - 31 * 86400000) }).where(eq(schema.productReading.id, v.id));
    expect(await expireOldProductPhotos(ctx.db, ctx.photos)).toBe(1);
    expect(ctx.photos.files.size).toBe(0);
  });
});

describe("interesses e compras", () => {
  it("cria supermercado na hora, aceita o mesmo produto em supermercados diferentes e não duplica supermercados", async () => {
    const ctx = await signedIn();
    const a = (await (await ctx.b.req("POST", "/me/interests", { name: "Azeite Gallo 1 L", priceMinor: 749, supermarketName: "Continente" })).json()) as InterestItem;
    expect(a).toMatchObject({ name: "Azeite Gallo 1 L", priceMinor: 749, currency: "EUR", supermarket: { name: "Continente" } });
    const b = (await (await ctx.b.req("POST", "/me/interests", { name: "Azeite Gallo 1 L", priceMinor: 699, supermarketName: "Pingo Doce" })).json()) as InterestItem;
    expect(b.supermarket!.name).toBe("Pingo Doce");
    await ctx.b.req("POST", "/me/interests", { name: "Pão", supermarketName: "  continente " });
    const sups = (await (await ctx.b.req("GET", "/me/supermarkets")).json()) as Supermarket[];
    expect(sups.map((s) => s.name)).toEqual(["Continente", "Pingo Doce"]);
    expect(((await (await ctx.b.req("GET", "/me/interests")).json()) as InterestItem[]).length).toBe(3);
  });

  it("guarda uma leitura nos interesses com a foto, e foto própria por PUT", async () => {
    const ctx = await signedIn();
    const r = (await (await ctx.b.upload("/me/products/fresh")).json()) as ProductReadingView;
    const i = (await (await ctx.b.req("POST", "/me/interests", { name: r.name, readingId: r.id })).json()) as InterestItem;
    expect(i).toMatchObject({ hasPhoto: true, readingId: r.id });
    expect((await ctx.b.req("GET", `/me/interests/${i.id}/photo`)).status).toBe(200);
    const plain = (await (await ctx.b.req("POST", "/me/interests", { name: "Arroz" })).json()) as InterestItem;
    const withPhoto = (await (await ctx.b.upload(`/me/interests/${plain.id}/photo`).then(() => ctx.b.req("GET", "/me/interests"))).json()) as InterestItem[];
    expect(withPhoto.find((x) => x.id === plain.id)!.hasPhoto).toBe(false); // POST não é PUT
    const put = await ctx.b.req("PUT", `/me/interests/${plain.id}/photo`, undefined, { bytes: new Uint8Array([0xff, 0xd8, 1]), type: "image/jpeg" });
    expect(((await put.json()) as InterestItem).hasPhoto).toBe(true);
  });

  it("lista de compras: texto livre, item dos interesses (com preço e onde), riscar e limpar comprados", async () => {
    const ctx = await signedIn();
    const azeite = (await (await ctx.b.req("POST", "/me/interests", { name: "Azeite", priceMinor: 699, supermarketName: "Pingo Doce" })).json()) as InterestItem;
    const pao = (await (await ctx.b.req("POST", "/me/shopping", { text: "Pão" })).json()) as ShoppingItem;
    const az = (await (await ctx.b.req("POST", "/me/shopping", { interestId: azeite.id })).json()) as ShoppingItem;
    expect(az).toMatchObject({ text: "Azeite", interest: { priceMinor: 699, supermarket: { name: "Pingo Doce" } } });
    await ctx.b.req("PATCH", `/me/shopping/${pao.id}`, { done: true });
    let list = (await (await ctx.b.req("GET", "/me/shopping")).json()) as ShoppingItem[];
    expect(list.map((i) => [i.text, i.done])).toEqual([["Azeite", false], ["Pão", true]]);
    await ctx.b.req("DELETE", "/me/shopping?done=true");
    list = (await (await ctx.b.req("GET", "/me/shopping")).json()) as ShoppingItem[];
    expect(list.map((i) => i.text)).toEqual(["Azeite"]);
  });

  it("não deixa mexer nas listas de outra pessoa; exportar e apagar conta incluem o supermercado", async () => {
    const ctx = await signedIn();
    const mine = (await (await ctx.b.req("POST", "/me/interests", { name: "Azeite", supermarketName: "Lidl" })).json()) as InterestItem;
    await ctx.b.upload("/me/products/fresh");
    const other = ctx.browser();
    await other.req("POST", "/auth/sign-up/email", { ...ana, email: "rui@example.com", name: "Rui" });
    const url = new URL(linkFrom(ctx.outbox.at(-1)!));
    await other.req("GET", url.pathname + url.search);
    expect((await other.req("DELETE", `/me/interests/${mine.id}`)).status).toBe(404);
    expect((await other.req("POST", "/me/shopping", { interestId: mine.id })).status).toBe(400);

    const exp = (await (await ctx.b.req("GET", "/me/export")).json()) as Record<string, unknown[]>;
    expect(exp.productReadings).toHaveLength(1);
    expect(exp.interests).toHaveLength(1);
    expect(exp.supermarkets).toHaveLength(1);
    await ctx.b.req("DELETE", "/me", { confirm: "DELETE" });
    expect(ctx.photos.files.size).toBe(0);
    expect(await ctx.db.select().from(schema.supermarket)).toHaveLength(0);
  });
});

describe("regras do supermercado", () => {
  it("semáforo FSA, aditivos, códigos E no texto, QR e códigos de barras", () => {
    expect(trafficLights(n({ fatG: 3, saturatedFatG: 1.6, sugarsG: 22.6, saltG: 0.3 }))).toEqual({ fatG: "low", saturatedFatG: "medium", sugarsG: "high", saltG: "low" });
    expect(trafficLights(n({ sugarsG: 10.6 }), true).sugarsG).toBe("medium");
    expect(findAdditive("E150d")?.code).toBe("E150a-d");
    expect(findAdditive("E1422")?.code).toBe("E1400-1450");
    expect(eCodesInText("acidulante (E 330), corante E150d e e-211")).toEqual(["E330", "E150D", "E211"]);
    const sulfite = additivesFor(["E220"], null, { conditions: [], allergies: ["sulphites"] });
    expect(sulfite[0]!.personal).toBe(true);
    expect(barcodeFromQr("(01)05601234567892")).toBe("5601234567892");
    expect(isValidBarcode("5601234567892")).toBe(true);
    expect(isValidBarcode("5601234567891")).toBe(false);
    expect(foodTablesFor("PT")).toEqual(["insa", "cofid", "usda"]);
    expect(foodTablesFor("ES")).toEqual(["efsa", "cofid", "usda"]);
    expect(foodTablesFor("BR")).toEqual(["taco", "cofid", "usda"]);
    expect(fillNutrientGaps({ ...emptyNutrients(), sugarsG: null }, { ...emptyNutrients(), sugarsG: 12 }).sugarsG).toBe(12);
    expect(foodTablesFor("PT", ["insa", "cofid", "usda"])).toEqual(["insa", "cofid", "usda"]);
    expect(foodTablesFor("US")).toEqual(["usda", "cofid"]);
    expect(foodTablesFor("PT", ["cofid", "usda"])).toEqual(["cofid", "usda"]);
  });

  it("converte o Open Food Facts (minerais em gramas → mg, alergénios, Nutri-Score)", () => {
    const p = fromOff(
      "5601234567892",
      {
        product_name: "Iogurte", product_name_pt: "Iogurte natural", brands: "Marca A, Marca B",
        nutriments: { "energy-kcal_100g": 60, proteins_100g: 4, calcium_100g: 0.12, salt_100g: 0.1 },
        allergens_tags: ["en:milk"], additives_tags: ["en:e440"], nutriscore_grade: "a", categories_tags: ["en:dairies"],
      },
      "pt",
    )!;
    expect(p).toMatchObject({ name: "Iogurte natural", brand: "Marca A", allergens: ["milk"], additives: ["E440"], nutriScore: "a", isDrink: false });
    expect(p.per100g!.calciumMg).toBe(120);
    expect(fromOff("1", { product_name: "X", nutriments: {} }, "pt")!.per100g).toBeNull();
  });
});
