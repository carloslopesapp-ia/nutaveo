/**
 * Conteúdo do Módulo 5 (receitas), por idioma: títulos, descrições, passos e nomes dos ingredientes.
 *
 * Analogia: o livro de receitas tem cinco edições. Os números (quantidades, tempos, nutrientes) vêm
 * da API e são iguais em todas; aqui só estão as palavras. Só se descarrega a edição do idioma da pessoa.
 * Nos passos, `{c:200}` é uma temperatura em °C: a app mostra °C ou °F conforme o idioma.
 */
import type { Locale } from "./index";

export type RecipeText = { title: string; description: string; steps: string[] };
export type RecipesContent = {
  units: Record<string, { one: string; other: string }>;
  ingredients: Record<string, string>;
  recipes: Record<string, RecipeText>;
};

const loaders: Record<Locale, () => Promise<{ default: unknown }>> = {
  "pt-PT": () => import("./content/recipes/pt-PT.json"),
  "pt-BR": () => import("./content/recipes/pt-BR.json"),
  "es-ES": () => import("./content/recipes/es-ES.json"),
  "en-GB": () => import("./content/recipes/en-GB.json"),
  "en-US": () => import("./content/recipes/en-US.json"),
};

const cache = new Map<Locale, RecipesContent>();

export async function loadRecipes(locale: Locale): Promise<RecipesContent> {
  const hit = cache.get(locale);
  if (hit) return hit;
  const content = (await loaders[locale]()).default as RecipesContent;
  cache.set(locale, content);
  return content;
}

/** 180 °C -> "180 °C"; nos EUA -> "350 °F" (arredondado a 25 °F, como nas receitas americanas). */
export function formatTemp(locale: Locale, celsius: number): string {
  if (locale !== "en-US") return `${celsius} °C`;
  return `${Math.round(((celsius * 9) / 5 + 32) / 25) * 25} °F`;
}

/** Troca `{c:200}` pelo valor no formato do idioma. */
export function formatTemps(locale: Locale, text: string): string {
  return text.replace(/\{c:(\d+)\}/g, (_, c: string) => formatTemp(locale, Number(c)));
}
