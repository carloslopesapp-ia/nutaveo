/** Leitura da resposta da IA de preços: com supermercado escolhido, só valem ligações do site dele. */
import { describe, expect, it } from "vitest";
import { PriceNotFound, parseCost } from "../src/ai/cost";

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
