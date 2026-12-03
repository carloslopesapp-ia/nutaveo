/**
 * Módulo 12: dicas alimentares (regras que não dependem do idioma).
 *
 * Analogia: é um calendário de destacar folhas. Há 30 dicas, e cada dia mostra a mesma folha a toda
 * a gente. Os textos de cada dica estão em @nutaveo/i18n (uma edição por idioma).
 */

/** Categorias pela ordem do índice. `icon` é um nome Lucide (a app converte). */
export const tipCategories = [
  { id: "hydration", icon: "Droplets" },
  { id: "fibre", icon: "Wheat" },
  { id: "protein", icon: "Egg" },
  { id: "iron", icon: "CircleDot" },
  { id: "calcium", icon: "Milk" },
  { id: "potassium", icon: "Banana" },
  { id: "storage", icon: "Refrigerator" },
  { id: "cooking", icon: "CookingPot" },
  { id: "shopping", icon: "ShoppingBasket" },
  { id: "habits", icon: "Sprout" },
] as const;
export type TipCategory = (typeof tipCategories)[number]["id"];
export const tipCategoryIds = tipCategories.map((c) => c.id) as TipCategory[];

/** Todas as dicas, pela ordem do índice (a mesma nos 5 idiomas; um teste confirma). */
export const tipIds = [
  "hyd-1", "hyd-2", "hyd-3",
  "fib-1", "fib-2", "fib-3",
  "pro-1", "pro-2", "pro-3",
  "iro-1", "iro-2", "iro-3",
  "cal-1", "cal-2", "cal-3",
  "pot-1", "pot-2", "pot-3",
  "sto-1", "sto-2", "sto-3",
  "coo-1", "coo-2", "coo-3",
  "sho-1", "sho-2", "sho-3",
  "hab-1", "hab-2", "hab-3",
] as const;
export type TipId = (typeof tipIds)[number];

export const isTipId = (value: string): value is TipId => (tipIds as readonly string[]).includes(value);

/**
 * Dica do dia: a mesma para toda a gente no mesmo dia (sem servidor nem base de dados).
 * Usa o dia do calendário de quem olha (não o fuso do servidor), por isso muda à meia-noite local.
 * Ex.: 3 de dezembro de 2026 -> sempre a mesma dica nesse dia.
 */
export function tipOfTheDay(date: Date = new Date(), ids: readonly string[] = tipIds): string {
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
  return ids[((day % ids.length) + ids.length) % ids.length]!;
}
