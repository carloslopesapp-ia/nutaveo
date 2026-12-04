/** Leitura da resposta da IA de preços: com supermercado escolhido, só valem ligações do site dele. */
import { describe, expect, it } from "vitest";
import { matchCostLines, sameIngredientName, unpricedIngredients } from "@nutaveo/domain";
import { PriceNotFound, parseCost, parseItem } from "../src/ai/cost";

const store = { name: "Pingo Doce", domain: "pingodoce.pt" };
const reply = (sources: unknown[], extra = {}) => JSON.stringify({ minMinor: 300, maxMinor: 450, sources, note: "ok", ...extra });
const src = (url: string) => ({ item: "Presunto", price: "2,50 €", store: "Qualquer", url });

describe("parseCost com supermercado", () => {
  it("aceita ligações do site (e subdomínios) e põe o nome do supermercado", () => {
    const r = parseCost(reply([src("https://www.pingodoce.pt/home/produtos/presunto"), src("https://loja.pingodoce.pt/x"), src("https://www.continente.pt/outro")]), "EUR", store);
    expect(r.sources.map((s) => s.url)).toEqual(["https://www.pingodoce.pt/home/produtos/presunto", "https://loja.pingodoce.pt/x"]);
    expect(r.sources.every((s) => s.store === "Pingo Doce")).toBe(true);
    expect(r.supermarket).toBe("Pingo Doce");
  });

  it("sem nenhuma ligação do site, ou com notFound, é 'preço não encontrado'", () => {
    expect(() => parseCost(reply([src("https://www.continente.pt/x")]), "EUR", store)).toThrow(PriceNotFound);
    expect(() => parseCost(JSON.stringify({ notFound: true, note: "precisa de login" }), "EUR", store)).toThrow(PriceNotFound);
    // Parecido não chega: "pingodoce.pt.falso.com" não é o site.
    expect(() => parseCost(reply([src("https://pingodoce.pt.falso.com/x")]), "EUR", store)).toThrow(PriceNotFound);
  });

  it("sem supermercado escolhido, qualquer cadeia https serve (como antes)", () => {
    const r = parseCost(reply([src("https://www.continente.pt/x")]), "EUR");
    expect(r.sources).toHaveLength(1);
    expect(r.supermarket).toBeUndefined();
  });
});

describe("preço por linha", () => {
  const store = { name: "Pingo Doce", domain: "pingodoce.pt" };
  it("com valores em todas as linhas, o total é a soma delas (e não o que a IA disse)", () => {
    const text = JSON.stringify({
      minMinor: 9999,
      maxMinor: 99999,
      sources: [
        { item: "Arroz", grams: 200, minMinor: 30, maxMinor: 40, price: "1,50 €/kg", store: "x", url: "https://www.pingodoce.pt/arroz" },
        { item: "Alho", grams: 8, minMinor: 10, maxMinor: 12, price: "9 €/kg", store: "x", url: "https://www.pingodoce.pt/alho" },
      ],
      note: "",
    });
    const c = parseCost(text, "EUR", store);
    expect([c.minMinor, c.maxMinor]).toEqual([40, 52]);
    expect(c.sources[0]).toMatchObject({ grams: 200, minMinor: 30, maxMinor: 40 });
  });

  it("custos antigos (sem valor por linha) continuam a valer o total da IA", () => {
    const text = JSON.stringify({ minMinor: 500, maxMinor: 700, sources: [{ item: "Arroz", price: "1", store: "x", url: "https://www.continente.pt/arroz" }], note: "" });
    const c = parseCost(text, "EUR");
    expect([c.minMinor, c.maxMinor]).toEqual([500, 700]);
    expect(c.sources[0]!.minMinor).toBeUndefined();
  });

  it("parseItem: só vale com valores e ligação do site da loja", () => {
    const ok = parseItem(JSON.stringify({ minMinor: 25, maxMinor: 30, price: "1,25 €/kg", url: "https://www.pingodoce.pt/arroz" }), { name: "Arroz", grams: 200 }, store);
    expect(ok).toMatchObject({ item: "Arroz", grams: 200, store: "Pingo Doce", minMinor: 25, maxMinor: 30 });
    expect(() => parseItem(JSON.stringify({ notFound: true }), { name: "Arroz", grams: 200 }, store)).toThrow(PriceNotFound);
    expect(() => parseItem(JSON.stringify({ minMinor: 25, maxMinor: 30, url: "https://www.continente.pt/arroz" }), { name: "Arroz", grams: 200 }, store)).toThrow(PriceNotFound);
    expect(() => parseItem(JSON.stringify({ minMinor: 30, maxMinor: 25, url: "https://www.pingodoce.pt/arroz" }), { name: "Arroz", grams: 200 }, store)).toThrow(PriceNotFound);
  });
});

describe("que linha de preço pertence a que ingrediente", () => {
  const ingredients = [{ name: "Cherne cru" }, { name: "Batata crua" }, { name: "Azeite (4 marcas)" }, { name: "Vinho branco" }, { name: "Cebola crua" }, { name: "Sal" }];
  const line = (item: string, ingredient?: string) => ({ item, ...(ingredient ? { ingredient } : {}), price: "x", store: "Continente", url: "https://www.continente.pt/x", minMinor: 1, maxMinor: 2 });

  it("nomes parecidos (como os que a IA escreve) contam como o mesmo ingrediente", () => {
    const sources = [line("Posta de cherne"), line("Batata Branca"), line("Azeite virgem extra (73,6 g ≈ 80 ml)"), line("Vinho branco (100 g ≈ 100 ml)"), line("Cebola crua")];
    expect(unpricedIngredients(ingredients, sources).map((x) => x.name)).toEqual(["Sal"]);
  });

  it("o nome que a IA copia do pedido vale mais do que a semelhança", () => {
    const sources = [line("Qualquer coisa", "Vinho branco")];
    expect(matchCostLines(ingredients, sources)).toEqual([3]);
    expect(sameIngredientName("Vinho branco", "Vinho tinto")).toBe(true); // mesma família: aceitável dentro da mesma receita
    expect(sameIngredientName("Sal", "Açúcar")).toBe(false);
  });
});
