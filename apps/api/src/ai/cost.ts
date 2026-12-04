/**
 * Custo aproximado de uma receita: a IA pesquisa preços reais de supermercado no país da receita
 * e devolve um intervalo na moeda local, com as fontes. Nada é inventado: sem fontes não há custo.
 */
import Anthropic from "@anthropic-ai/sdk";
import { markets, type Country, type CostEstimate, type CostSource } from "@nutaveo/domain";

export type CostRequest = { country: Country; title: string; servings: number; ingredients: { name: string; grams: number }[]; supermarket?: { name: string; domain: string } };

/** O supermercado escolhido não mostra preços (muitos precisam de login ou de escolher a loja). */
export class PriceNotFound extends Error {
  constructor(public supermarket: string) {
    super(`price_not_found: ${supermarket}`);
  }
}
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
      const store = req.supermarket;
      const response = await client.messages.create({
        model: opts.model,
        max_tokens: 4000,
        system: SYSTEM,
        tools: [
          {
            type: "web_search_20250305",
            name: "web_search",
            max_uses: 8,
            user_location: { type: "approximate", country: market.country === "GB" ? "GB" : market.country },
            // Com um supermercado escolhido, a pesquisa só pode ver o site dele.
            ...(store ? { allowed_domains: [store.domain] } : {}),
          },
        ] as never,
        messages: [
          {
            role: "user",
            content: `${store ? `ONLY use the supermarket "${store.name}" (site ${store.domain}); use no other store. If that site does not show prices (many need a login or a chosen store), reply with exactly {"notFound":true,"note":"why"} and nothing else.\n` : ""}Country: ${countryName[req.country]}. Currency: ${market.currency}.\nRecipe: ${req.title} (${req.servings} servings). Quantities for the whole recipe:\n${list}`,
          },
        ],
      });
      const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
      return parseCost(text, market.currency, store);
    },
  };
}

/** Lê e valida a resposta da IA; sem fontes reais (https) ou sem números, falha. */
export function parseCost(text: string, currency: string, store?: { name: string; domain: string }): CostEstimate {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("cost: sem JSON");
  const raw = JSON.parse(m[0]) as { minMinor?: unknown; maxMinor?: unknown; sources?: unknown; note?: unknown; notFound?: unknown };
  if (store && raw.notFound === true) throw new PriceNotFound(store.name);
  const min = Number(raw.minMinor);
  const max = Number(raw.maxMinor);
  if (!Number.isFinite(min) || !Number.isFinite(max) || min <= 0 || max < min || max > 10_000_000) throw new Error("cost: valores inválidos");
  const sources: CostSource[] = (Array.isArray(raw.sources) ? raw.sources : [])
    .map((s: Record<string, unknown>) => ({ item: String(s.item ?? "").slice(0, 120), price: String(s.price ?? "").slice(0, 60), store: String(s.store ?? "").slice(0, 80), url: String(s.url ?? "") }))
    .filter((s) => /^https:\/\//.test(s.url) && s.item);
  if (store) {
    // Só valem ligações do site do supermercado escolhido; sem nenhuma, não houve preço lá.
    const host = (u: string) => {
      try {
        return new URL(u).hostname.toLowerCase();
      } catch {
        return "";
      }
    };
    const own = sources.filter((x) => host(x.url) === store.domain || host(x.url).endsWith(`.${store.domain}`)).map((x) => ({ ...x, store: store.name }));
    if (own.length === 0) throw new PriceNotFound(store.name);
    return { minMinor: Math.round(min), maxMinor: Math.round(max), currency, sources: own, note: String(raw.note ?? "").slice(0, 300), supermarket: store.name };
  }
  if (sources.length === 0) throw new Error("cost: sem fontes");
  return { minMinor: Math.round(min), maxMinor: Math.round(max), currency, sources, note: String(raw.note ?? "").slice(0, 300) };
}

/** Para os testes. `missing` = domínios onde "não há preços" (como muitos supermercados reais). */
export function fakeCost(opts: { missing?: string[] } = {}): CostEstimator {
  return {
    model: "fake",
    async estimate(req) {
      const currency = markets[req.country].currency;
      const store = req.supermarket;
      if (store && opts.missing?.includes(store.domain)) throw new PriceNotFound(store.name);
      return {
        minMinor: 300,
        maxMinor: 450,
        currency,
        sources: [{ item: req.ingredients[0]?.name ?? "item", price: "1.00", store: store?.name ?? "Loja de teste", url: store ? `https://www.${store.domain}/preco` : "https://example.com/preco" }],
        note: "Teste.",
        ...(store ? { supermarket: store.name } : {}),
      };
    },
  };
}
