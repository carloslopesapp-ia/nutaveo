/**
 * Módulo 10: perigos alimentares (regras sem texto; os textos estão em @nutaveo/i18n/hazards).
 *
 * Analogia: o módulo é uma biblioteca com 21 fichas. Estas regras são o "índice remissivo":
 * dizem que ficha abrir quando a pessoa está a olhar para um prato (Módulo 3) ou para um produto
 * (Módulo 4), e como somar as respostas da lista de verificação.
 * Linguagem sempre informativa: nunca doses, diagnósticos ou prescrições.
 */
import type { Country } from "./markets";
import type { FoodTag } from "./plates";

export const hazardSlugs = [
  "bolores", "salmonela", "listeria", "campylobacter", "ecoli", "staphylococcus", "botulismo", "bacillus-cereus",
  "mercurio", "microplasticos", "acrilamida", "nitritos-nitratos", "pfas", "pesticidas", "metais-pesados", "histamina",
  "parasitas", "alimentos-estragados", "contaminacao-cruzada", "temperaturas", "validade",
] as const;
export type HazardSlug = (typeof hazardSlugs)[number];
export const isHazardSlug = (v: string): v is HazardSlug => (hazardSlugs as readonly string[]).includes(v);

/** Máximo de fichas sugeridas debaixo de um prato ou produto (para não encher o ecrã). */
export const MAX_RELATED_HAZARDS = 4;

/** Marca de um alimento do prato -> fichas que costumam interessar (da mais para a menos relevante). */
export const hazardsByFoodTag: Record<FoodTag, HazardSlug[]> = {
  meat: ["campylobacter", "salmonela", "ecoli", "contaminacao-cruzada"],
  processed_meat: ["nitritos-nitratos", "listeria"],
  fish: ["mercurio", "parasitas", "histamina"],
  seafood: ["metais-pesados", "microplasticos", "parasitas"],
  dairy: ["listeria"],
  egg: ["salmonela"],
  fried: ["acrilamida"],
  added_sugar: [],
  whole_grain: [],
  vegetable: ["pesticidas"],
  fruit: ["pesticidas"],
  legume: [],
};

/** Aditivo (código E) -> ficha. Só os que têm ficha própria. */
export const hazardsByAdditive: Record<string, HazardSlug> = {
  E249: "nitritos-nitratos",
  E250: "nitritos-nitratos",
  E251: "nitritos-nitratos",
  E252: "nitritos-nitratos",
};

/** Ordena por número de vezes que cada ficha foi sugerida (empate: mantém a ordem de chegada). */
function rank(slugs: HazardSlug[]): HazardSlug[] {
  const count = new Map<HazardSlug, number>();
  for (const s of slugs) count.set(s, (count.get(s) ?? 0) + 1);
  return [...count.keys()].sort((a, b) => (count.get(b) ?? 0) - (count.get(a) ?? 0));
}

/** Fichas relacionadas com um prato (pelas marcas dos alimentos). */
export function hazardsForPlate(foodTags: readonly (readonly FoodTag[])[]): HazardSlug[] {
  const out: HazardSlug[] = [];
  for (const tags of foodTags) for (const tag of tags) out.push(...hazardsByFoodTag[tag]);
  return rank(out).slice(0, MAX_RELATED_HAZARDS);
}

/**
 * Fichas relacionadas com um produto embalado:
 * - os aditivos que têm ficha (nitritos),
 * - a ficha da validade quando o produto tem data,
 * - as fichas cujas palavras-chave (no idioma da pessoa) aparecem no nome (`keywordSlugs`, calculado pela app).
 */
export function hazardsForProduct(input: { additiveCodes: readonly string[]; hasExpiry: boolean; keywordSlugs?: readonly HazardSlug[] }): HazardSlug[] {
  const out: HazardSlug[] = [];
  for (const code of input.additiveCodes) {
    const slug = hazardsByAdditive[code.toUpperCase()];
    if (slug) out.push(slug);
  }
  out.push(...(input.keywordSlugs ?? []));
  const ranked = rank(out);
  if (input.hasExpiry && !ranked.includes("validade")) ranked.push("validade");
  return ranked.slice(0, MAX_RELATED_HAZARDS);
}

/** Tira acentos, maiúsculas e pontuação, para comparar palavras ("Pão" = "pao"). */
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/**
 * Que fichas têm uma palavra-chave no texto (ex.: o nome de um produto)? Compara palavras inteiras
 * (com plural simples), para "ham" não se confundir com "chamomile".
 * As palavras-chave vêm do conteúdo de cada idioma (`keywords`).
 */
export function matchHazardKeywords(text: string, entries: readonly { slug: string; keywords: readonly string[] }[]): HazardSlug[] {
  const hay = ` ${plain(text)} `;
  if (hay.trim() === "") return [];
  const out: HazardSlug[] = [];
  for (const e of entries) {
    if (!isHazardSlug(e.slug)) continue;
    const hit = e.keywords.some((kw) => {
      const w = plain(kw);
      return w.length >= 3 && [` ${w} `, ` ${w}s `, ` ${w}es `].some((needle) => hay.includes(needle));
    });
    if (hit) out.push(e.slug);
  }
  return out;
}

// ---------- Lista de verificação: "posso comer isto?" ----------

export type ChecklistLevel = "very_high" | "high" | "medium";
export type ChecklistOutcome = "discard" | "caution" | "ok";

/**
 * Soma as respostas "sim".
 * - Qualquer "sim" muito grave, ou 2 ou mais graves: deitar fora.
 * - 1 grave, ou 2 ou mais "sim" de qualquer tipo: ter cuidado.
 * - Senão: aparentemente seguro (a app avisa que a vista e o cheiro não garantem nada).
 */
export function checklistOutcome(yesRisks: readonly ChecklistLevel[]): ChecklistOutcome {
  const veryHigh = yesRisks.filter((r) => r === "very_high").length;
  const high = yesRisks.filter((r) => r === "high").length;
  if (veryHigh >= 1 || high >= 2) return "discard";
  if (high === 1 || yesRisks.length >= 2) return "caution";
  return "ok";
}

// ---------- Alertas oficiais e emergência (por país) ----------

/**
 * Cada país tem a sua entidade que publica retiradas de produtos do mercado e um número
 * para intoxicações. A Nutaveo só liga para lá: não copia alertas (podem mudar a qualquer hora).
 * Carlos: confirmar estes endereços e números antes de publicar (ver docs/MODULO-10.md).
 */
export const officialAlerts: Record<Country, { authority: string; url: string; emergency: string; poison: { label: string; phone: string } | null }> = {
  PT: { authority: "ASAE", url: "https://www.asae.gov.pt", emergency: "112", poison: { label: "CIAV", phone: "800 250 250" } },
  ES: { authority: "AESAN", url: "https://www.aesan.gob.es", emergency: "112", poison: { label: "Instituto Nacional de Toxicología", phone: "91 562 04 20" } },
  BR: { authority: "Anvisa", url: "https://www.gov.br/anvisa", emergency: "192", poison: { label: "Disque-Intoxicação", phone: "0800 722 6001" } },
  GB: { authority: "FSA", url: "https://www.food.gov.uk/news-alerts/search/alerts", emergency: "999", poison: { label: "NHS", phone: "111" } },
  US: { authority: "FDA", url: "https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts", emergency: "911", poison: { label: "Poison Help", phone: "1-800-222-1222" } },
};
