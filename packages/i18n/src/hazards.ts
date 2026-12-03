/**
 * Conteúdo do Módulo 10 (perigos alimentares), por idioma.
 *
 * Analogia: é uma enciclopédia com cinco edições. Cada edição (idioma) tem as mesmas 21 fichas,
 * escritas para o país (ex.: °F e polegadas nos EUA). Só se abre a edição do idioma da pessoa:
 * o `import()` faz o Vite pôr cada uma num ficheiro à parte, por isso a app não carrega as outras quatro.
 *
 * Os campos "neutros" (slug, categoria, ícone, risco, evidência, veredictos) são iguais em todos
 * os idiomas; um teste confirma isso. Só os textos mudam.
 */
import type { Locale } from "./index";

export const hazardCategories = ["biological", "chemical", "guide"] as const;
export type HazardCategory = (typeof hazardCategories)[number];

/** 1 (baixo) a 5 (muito alto). */
export type Level = 1 | 2 | 3 | 4 | 5;
export type Verdict = "false" | "true" | "depends";

/** Estado numa tabela (ex.: "posso guardar o resto?" ou "quanto mercúrio tem?"). */
export const tableStatuses = ["safe", "partial", "unsafe", "very_low", "low", "medium", "high", "very_high"] as const;
export type TableStatus = (typeof tableStatuses)[number];

export type HazardBlock =
  | { kind: "table"; title: string; rows: { label: string; status: TableStatus; note: string }[] }
  | { kind: "cards"; title: string; items: { title: string; lines: { label: string; text: string }[] }[] }
  | { kind: "list"; title: string; items: string[] }
  | { kind: "scale"; title: string; items: { label: string; note: string; color: string }[] }
  | { kind: "facts"; title: string; items: { label: string; value: string; note: string; tone: "freeze" | "cold" | "danger" | "hot" | "cook" }[] }
  | { kind: "callout"; text: string };

export type HazardEntry = {
  slug: string;
  category: HazardCategory;
  /** Nome de um ícone Lucide (a app converte). */
  icon: string;
  risk: Level;
  evidence: Level;
  /** Códigos E que apontam para esta ficha (ex.: nitritos). */
  additives?: string[];
  name: string;
  summary: string;
  /** Palavras que, no nome de um produto, sugerem esta ficha (por idioma). */
  keywords: string[];
  whatIs: string;
  whereFound?: string[];
  blocks?: HazardBlock[];
  risks: string;
  vulnerable: string[];
  prevention: string[];
  evidenceNote: string;
  myths: { text: string; verdict: Verdict; explanation: string }[];
  faqs: { q: string; a: string }[];
};

export const riskProfiles = ["pregnant", "children", "elderly", "immunocompromised"] as const;
export type RiskProfile = (typeof riskProfiles)[number];
export type ProfileAlert = { hazard: string; severity: "critical" | "high" | "medium"; title: string; text: string };

export type ChecklistRisk = "very_high" | "high" | "medium";
export type ChecklistItem = { id: number; question: string; risk: ChecklistRisk; advice: string };

export type HazardsContent = {
  hazards: HazardEntry[];
  profiles: Record<RiskProfile, { name: string; alerts: ProfileAlert[] }>;
  checklist: ChecklistItem[];
};

const loaders: Record<Locale, () => Promise<{ default: unknown }>> = {
  "pt-PT": () => import("./content/hazards/pt-PT.json"),
  "pt-BR": () => import("./content/hazards/pt-BR.json"),
  "es-ES": () => import("./content/hazards/es-ES.json"),
  "en-GB": () => import("./content/hazards/en-GB.json"),
  "en-US": () => import("./content/hazards/en-US.json"),
};

const cache = new Map<Locale, HazardsContent>();

/** Abre a edição do idioma (só descarrega o ficheiro desse idioma, uma vez). */
export async function loadHazards(locale: Locale): Promise<HazardsContent> {
  const hit = cache.get(locale);
  if (hit) return hit;
  const mod = await loaders[locale]();
  const content = mod.default as HazardsContent;
  cache.set(locale, content);
  return content;
}
