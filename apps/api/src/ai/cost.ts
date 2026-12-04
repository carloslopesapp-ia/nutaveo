/**
 * Custo aproximado de uma receita: a IA pesquisa preços reais de supermercado no país da receita
 * e devolve um intervalo na moeda local, com as fontes. Nada é inventado: sem fontes não há custo.
 */
import Anthropic from "@anthropic-ai/sdk";
import { costTotals, markets, type Country, type CostEstimate, type CostSource } from "@nutaveo/domain";

export type CostRequest = { country: Country; title: string; servings: number; ingredients: { name: string; grams: number }[]; supermarket?: { name: string; domain: string } };

/** O supermercado escolhido não mostra preços (muitos precisam de login ou de escolher a loja). */
export class PriceNotFound extends Error {
  constructor(public supermarket: string) {
    super(`price_not_found: ${supermarket}`);
  }
}
export type ItemPriceRequest = { country: Country; item: { name: string; grams: number }; supermarket: { name: string; domain: string } };
export type CostEstimator = { model: string; estimate(req: CostRequest): Promise<CostEstimate>; priceItem(req: ItemPriceRequest): Promise<CostSource> };

const noteLanguage: Record<string, string> = { "pt-PT": "European Portuguese", "pt-BR": "Brazilian Portuguese", "es-ES": "Spanish", "en-GB": "English", "en-US": "English" };
const countryName: Record<Country, string> = { PT: "Portugal", ES: "Spain", BR: "Brazil", GB: "the United Kingdom", US: "the United States" };

const SYSTEM = `You estimate the grocery cost of a recipe for Nutaveo, a food-education app.
Use web search to find CURRENT supermarket prices in the given country (online shelf prices from national supermarket chains).
Rules:
- Work out the cost of the quantity actually used of each ingredient (price per kg or per litre x grams used), not the whole pack.
- Add the ingredients up to a total for the whole recipe, then give a range: min = cheapest chain or own-brand price, max = a mid-range brand. The totals must equal the sum of the sources.
- Amounts are in the MINOR unit of the local currency (cents, pence, centavos), integers.
- sources: one entry per ingredient you actually priced, with "ingredient" (the ingredient name copied EXACTLY as listed in the request), "item" (the product you priced), "grams" (the grams used), "minMinor"/"maxMinor" (the cost of THAT quantity only: min = cheapest or own-brand, max = mid-range brand; integers in minor units), the real store name and the real URL of the product page you used. The URL must open THAT exact product (for example the ham page for ham, never a page for another product or a general category like meat); if you did not see the exact product page, leave that ingredient out of sources and say so in note. Smoked and cured products (presunto, chourico, bacon) are their own products, not fresh meat. Never invent a URL. If you could not find a price for an ingredient, say so in note and leave it out of sources.
- Reply with ONE JSON object only, no markdown: {"minMinor":int,"maxMinor":int,"sources":[{"ingredient":str,"item":str,"grams":number,"minMinor":int,"maxMinor":int,"price":str,"store":str,"url":str}],"note":str}
- note: one short sentence in the language requested by the user message, with the date range of the prices and any ingredient you could not price.`;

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
            content: `${store ? `ONLY use the supermarket "${store.name}" (site ${store.domain}); use no other store. If that site does not show prices (many need a login or a chosen store), reply with exactly {"notFound":true,"note":"why"} and nothing else.\n` : ""}Country: ${countryName[req.country]}. Currency: ${market.currency}. Write "note" in ${noteLanguage[market.locale]}.\nRecipe: ${req.title} (${req.servings} servings). Quantities for the whole recipe:\n${list}`,
          },
        ],
      });
      const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
      return parseCost(text, market.currency, store);
    },
    async priceItem(req) {
      const market = markets[req.country];
      const response = await client.messages.create({
        model: opts.model,
        max_tokens: 1500,
        system: ITEM_SYSTEM,
        tools: [
          {
            type: "web_search_20250305",
            name: "web_search",
            max_uses: 4,
            user_location: { type: "approximate", country: market.country === "GB" ? "GB" : market.country },
            allowed_domains: [req.supermarket.domain],
          },
        ] as never,
        messages: [
          {
            role: "user",
            content: `Supermarket: "${req.supermarket.name}" (site ${req.supermarket.domain}). Country: ${countryName[req.country]}. Currency: ${market.currency}.\nIngredient: ${req.item.name}. Quantity used: ${req.item.grams} g.`,
          },
        ],
      });
      const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
      return parseItem(text, req.item, req.supermarket);
    },
  };
}

const ITEM_SYSTEM = `You price ONE ingredient at ONE supermarket for Nutaveo, a food-education app.
Use web search on the given supermarket site only. Find the exact product (for example ham for ham, never a general category page), then work out the cost of the quantity actually used (price per kg or litre x grams), not the whole pack.
Reply with ONE JSON object only, no markdown: {"item":str,"minMinor":int,"maxMinor":int,"price":str,"url":str}
- minMinor/maxMinor: cost of THAT quantity in the MINOR unit of the local currency (cents, pence, centavos), integers; min = cheapest or own-brand product, max = a mid-range product (equal if there is only one).
- url: the real https URL of the product page you used. Never invent a URL.
- If the site does not show prices, or you did not find this ingredient there, reply exactly {"notFound":true}.`;

/** Lê e valida a resposta da IA; sem fontes reais (https) ou sem números, falha. */
export function parseCost(text: string, currency: string, store?: { name: string; domain: string }): CostEstimate {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("cost: sem JSON");
  const raw = JSON.parse(m[0]) as { minMinor?: unknown; maxMinor?: unknown; sources?: unknown; note?: unknown; notFound?: unknown };
  if (store && raw.notFound === true) throw new PriceNotFound(store.name);
  const sources: CostSource[] = (Array.isArray(raw.sources) ? raw.sources : [])
    .map((s: Record<string, unknown>) => {
      const min = Number(s.minMinor);
      const max = Number(s.maxMinor);
      const grams = Number(s.grams);
      return {
        item: String(s.item ?? s.ingredient ?? "").slice(0, 120),
        ...(s.ingredient ? { ingredient: String(s.ingredient).slice(0, 120) } : {}),
        price: String(s.price ?? "").slice(0, 60),
        store: String(s.store ?? "").slice(0, 80),
        url: String(s.url ?? ""),
        ...(Number.isFinite(grams) && grams > 0 && grams < 1_000_000 ? { grams } : {}),
        ...(s.minMinor != null && s.maxMinor != null && Number.isFinite(min) && Number.isFinite(max) && min >= 0 && max >= min && max <= 10_000_000 ? { minMinor: Math.round(min), maxMinor: Math.round(max) } : {}),
      } as CostSource;
    })
    .filter((s) => /^https:\/\//.test(s.url) && s.item);
  // Com valores em todas as linhas, o total é a soma delas; senão, vale o total que a IA deu.
  const totalsOf = (list: CostSource[]) => {
    const sum = costTotals(list);
    if (sum) return sum;
    const min = Number(raw.minMinor);
    const max = Number(raw.maxMinor);
    if (!Number.isFinite(min) || !Number.isFinite(max) || min <= 0 || max < min || max > 10_000_000) throw new Error("cost: valores inválidos");
    return { minMinor: Math.round(min), maxMinor: Math.round(max) };
  };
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
    return { ...totalsOf(own), currency, sources: own, note: String(raw.note ?? "").slice(0, 300), supermarket: store.name };
  }
  if (sources.length === 0) throw new Error("cost: sem fontes");
  return { ...totalsOf(sources), currency, sources, note: String(raw.note ?? "").slice(0, 300) };
}

/** Lê o preço de UM ingrediente num supermercado; sem preço ou fora do site da loja, não houve preço lá. */
export function parseItem(text: string, item: { name: string; grams: number }, store: { name: string; domain: string }): CostSource {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("cost: sem JSON");
  const raw = JSON.parse(m[0]) as Record<string, unknown>;
  if (raw.notFound === true) throw new PriceNotFound(store.name);
  const min = Number(raw.minMinor);
  const max = Number(raw.maxMinor);
  const url = String(raw.url ?? "");
  let host = "";
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    host = "";
  }
  const ownSite = host === store.domain || host.endsWith(`.${store.domain}`);
  if (!/^https:\/\//.test(url) || !ownSite || !Number.isFinite(min) || !Number.isFinite(max) || min < 0 || max < min || max > 10_000_000) throw new PriceNotFound(store.name);
  return { item: item.name, ingredient: item.name, grams: item.grams, price: String(raw.price ?? "").slice(0, 60), store: store.name, url, minMinor: Math.round(min), maxMinor: Math.round(max) };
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
        minMinor: req.ingredients.length * 100,
        maxMinor: req.ingredients.length * 150,
        currency,
        sources: req.ingredients.map((i) => ({ item: i.name, ingredient: i.name, grams: i.grams, price: "1.00", store: store?.name ?? "Loja de teste", url: store ? `https://www.${store.domain}/preco` : "https://example.com/preco", minMinor: 100, maxMinor: 150 })),
        note: "Teste.",
        ...(store ? { supermarket: store.name } : {}),
      };
    },
    async priceItem(req) {
      if (opts.missing?.includes(req.supermarket.domain)) throw new PriceNotFound(req.supermarket.name);
      // Preço de teste que depende da loja, para os testes verem a diferença.
      const base = 50 + req.supermarket.domain.length * 10;
      return { item: req.item.name, ingredient: req.item.name, grams: req.item.grams, price: "0.50", store: req.supermarket.name, url: `https://www.${req.supermarket.domain}/item`, minMinor: base, maxMinor: base + 20 };
    },
  };
}
