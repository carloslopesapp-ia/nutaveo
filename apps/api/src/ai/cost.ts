/**
 * Custo aproximado de uma receita: a IA pesquisa preços reais de supermercado no país da receita
 * e devolve um intervalo na moeda local, com as fontes. Nada é inventado: sem fontes não há custo.
 */
import Anthropic from "@anthropic-ai/sdk";
import { markets, type Country, type CostEstimate, type CostSource } from "@nutaveo/domain";

export type CostRequest = { country: Country; title: string; servings: number; ingredients: { name: string; grams: number }[] };
export type CostEstimator = { model: string; estimate(req: CostRequest): Promise<CostEstimate> };

const countryName: Record<Country, string> = { PT: "Portugal", ES: "Spain", BR: "Brazil", GB: "the United Kingdom", US: "the United States" };

const SYSTEM = `You estimate the grocery cost of a recipe for Nutaveo, a food-education app.
Use web search to find CURRENT supermarket prices in the given country (online shelf prices from national supermarket chains).
Rules:
- Work out the cost of the quantity actually used of each ingredient (price per kg or per litre x grams used), not the whole pack.
- Add the ingredients up to a total for the whole recipe, then give a range: min = cheapest chain or own-brand price, max = a mid-range brand.
- Amounts are in the MINOR unit of the local currency (cents, pence, centavos), integers.
- sources: one entry per main ingredient you actually priced, with the real store name and the real URL of the product page you used. The URL must open THAT exact product (for example the ham page for ham, never a page for another product or a general category like meat); if you did not see the exact product page, leave that ingredient out of sources and say so in note. Smoked and cured products (presunto, chourico, bacon) are their own products, not fresh meat. Never invent a URL. If you could not find a price for an ingredient, say so in note and leave it out of sources.
- Reply with ONE JSON object only, no markdown: {"minMinor":int,"maxMinor":int,"sources":[{"item":str,"price":str,"store":str,"url":str}],"note":str}
- note: one short sentence in English with the date range of the prices and any ingredient you could not price.`;

export function claudeCost(opts: { apiKey: string; model: string }): CostEstimator {
  const client = new Anthropic({ apiKey: opts.apiKey, maxRetries: 1, timeout: 110_000 });
  return {
    model: opts.model,
    async estimate(req) {
      const market = markets[req.country];
      const list = req.ingredients.map((i) => `- ${i.name}: ${i.grams} g`).join("\n");
      const response = await client.messages.create({
        model: opts.model,
        max_tokens: 4000,
        system: SYSTEM,
        tools: [
          { type: "web_search_20250305", name: "web_search", max_uses: 8, user_location: { type: "approximate", country: market.country === "GB" ? "GB" : market.country } },
        ] as never,
        messages: [
          {
            role: "user",
            content: `Country: ${countryName[req.country]}. Currency: ${market.currency}.\nRecipe: ${req.title} (${req.servings} servings). Quantities for the whole recipe:\n${list}`,
          },
        ],
      });
      const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
      return parseCost(text, market.currency);
    },
  };
}

/** Lê e valida a resposta da IA; sem fontes reais (https) ou sem números, falha. */
export function parseCost(text: string, currency: string): CostEstimate {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("cost: sem JSON");
  const raw = JSON.parse(m[0]) as { minMinor?: unknown; maxMinor?: unknown; sources?: unknown; note?: unknown };
  const min = Number(raw.minMinor);
  const max = Number(raw.maxMinor);
  if (!Number.isFinite(min) || !Number.isFinite(max) || min <= 0 || max < min || max > 10_000_000) throw new Error("cost: valores inválidos");
  const sources: CostSource[] = (Array.isArray(raw.sources) ? raw.sources : [])
    .map((s: Record<string, unknown>) => ({ item: String(s.item ?? "").slice(0, 120), price: String(s.price ?? "").slice(0, 60), store: String(s.store ?? "").slice(0, 80), url: String(s.url ?? "") }))
    .filter((s) => /^https:\/\//.test(s.url) && s.item);
  if (sources.length === 0) throw new Error("cost: sem fontes");
  return { minMinor: Math.round(min), maxMinor: Math.round(max), currency, sources, note: String(raw.note ?? "").slice(0, 300) };
}

export function fakeCost(): CostEstimator {
  return {
    model: "fake",
    async estimate(req) {
      const currency = markets[req.country].currency;
      return {
        minMinor: 300,
        maxMinor: 450,
        currency,
        sources: [{ item: req.ingredients[0]?.name ?? "item", price: "1.00", store: "Loja de teste", url: "https://example.com/preco" }],
        note: "Teste.",
      };
    },
  };
}
