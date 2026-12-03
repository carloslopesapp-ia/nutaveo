/**
 * Conteúdo do Módulo 11 (aditivos), por idioma.
 *
 * Analogia: é um dicionário de 133 entradas. Cada entrada tem uma parte "de código" (função, quem deve
 * ter cuidado, vegano, estatuto: traduzida pelas chaves da interface) e uma parte de texto livre
 * (nome, efeitos, origem, onde aparece). Por agora o texto livre só existe em português; os outros
 * idiomas mostram-no em português com um aviso, até haver tradução (ver docs/MODULO-11.md).
 *
 * Como nos perigos, o `import()` põe cada ficheiro à parte: só se descarrega o que se vai usar.
 */
import type { Locale } from "./index";

export const additiveFoodTypes = ["beverages", "sweets", "dairy_fats", "preserves_sauces", "bakery", "desserts", "base_other", "meat_fish", "snacks", "diet", "ready_meals", "plant"] as const;
export type AdditiveFoodType = (typeof additiveFoodTypes)[number];

/** Estatuto na UE e nos EUA (resumo; o detalhe pode mudar com as autoridades). */
export const euStatuses = ["approved", "restricted", "warning", "banned"] as const;
export const usStatuses = ["approved", "restricted", "banned", "unknown"] as const;
export type EuStatus = (typeof euStatuses)[number];
export type UsStatus = (typeof usStatuses)[number];
export type Tri = "yes" | "no" | "maybe";

export type AdditiveItem = {
  /** Como está na base: "E330", "E150a-d", "E306-309". */
  code: string;
  /** Chaves de `additive.function.*`. */
  functions: string[];
  caution: boolean;
  bannedEU: boolean;
  /** Chaves de `additives.group.*`. */
  groups: string[];
  vegan: Tri;
  vegetarian: Tri;
  /** Alergénios da UE (chaves de `allergen.*`). */
  allergens: string[];
  eu: EuStatus;
  us: UsStatus;
  foodTypes: AdditiveFoodType[];
  // Texto livre (pt-PT)
  name: string;
  category: string;
  functionText: string;
  foods: string;
  adverse: string;
  origin: string;
  whoShouldAvoid: string;
  allergenText: string | null;
  veganNote: string | null;
};

export type AdditivesContent = { version: string; updated: string; items: AdditiveItem[] };

/** Locais com texto livre traduzido. O pt-BR lê o pt-PT (ver `hasOwnTexts`). */
const loaders: Partial<Record<Locale, () => Promise<{ default: unknown }>>> = {
  "pt-PT": () => import("./content/additives/pt-PT.json"),
  "es-ES": () => import("./content/additives/es-ES.json"),
  "en-GB": () => import("./content/additives/en-GB.json"),
  "en-US": () => import("./content/additives/en-US.json"),
};
const textsOf = (locale: Locale): Locale => (locale in loaders ? locale : "pt-PT");

/** O português do Brasil lê o texto em pt-PT sem aviso (a diferença é só de vocabulário). */
export const hasOwnTexts = (locale: Locale) => locale in loaders || locale === "pt-BR";

const cache = new Map<Locale, AdditivesContent>();

export async function loadAdditives(locale: Locale): Promise<AdditivesContent> {
  const file = textsOf(locale);
  const hit = cache.get(file);
  if (hit) return hit;
  const mod = await loaders[file]!();
  const content = mod.default as AdditivesContent;
  cache.set(file, content);
  return content;
}
