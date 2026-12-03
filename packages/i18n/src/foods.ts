/**
 * Conteúdo do Módulo 6 (dicionário de alimentos), por idioma.
 *
 * Analogia: as "legendas" do dicionário. Os alimentos vêm das tabelas oficiais (nos idiomas delas); aqui está o
 * texto que a Nutaveo escreve em cada idioma sobre cada prateleira (carne de vaca, peixe gordo, fruta...):
 * o que é, como escolher e guardar, e quem deve ter cuidado. Só se descarrega o ficheiro do idioma da pessoa.
 */
import type { Locale } from "./index";

export type FoodGroupText = { name: string; blurb: string };
export type FoodSubjectText = { name: string; about: string; choose: string; care: string };
export type FoodsContent = {
  groups: Record<string, FoodGroupText>;
  subjects: Record<string, FoodSubjectText>;
};

const loaders: Record<Locale, () => Promise<{ default: unknown }>> = {
  "pt-PT": () => import("./content/foods/pt-PT.json"),
  "pt-BR": () => import("./content/foods/pt-BR.json"),
  "es-ES": () => import("./content/foods/es-ES.json"),
  "en-GB": () => import("./content/foods/en-GB.json"),
  "en-US": () => import("./content/foods/en-US.json"),
};

const cache = new Map<Locale, FoodsContent>();

export async function loadFoods(locale: Locale): Promise<FoodsContent> {
  const hit = cache.get(locale);
  if (hit) return hit;
  const content = (await loaders[locale]()).default as FoodsContent;
  cache.set(locale, content);
  return content;
}
