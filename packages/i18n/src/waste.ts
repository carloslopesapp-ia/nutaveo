/**
 * Conteúdo do Módulo 7 (desperdício alimentar), por idioma: título, descrição, passos, conservação e cuidado de cada artigo.
 *
 * Analogia: o caderno de truques da avó tem cinco edições. Os números (tempos, quantidades, nutrientes) vêm
 * da API e são iguais em todas; aqui só estão as palavras. Só se descarrega a edição do idioma da pessoa.
 * Nos passos, `{c:200}` é uma temperatura em °C (ver formatTemps em ./recipes).
 */
import type { Locale } from "./index";

export type WasteArticleText = {
  title: string;
  /** O que a pessoa ia deitar fora (legenda da imagem "antes"). */
  scrap: string;
  description: string;
  steps: string[];
  keep: string;
  safety: string;
};
export type WasteContent = { articles: Record<string, WasteArticleText> };

const loaders: Record<Locale, () => Promise<{ default: unknown }>> = {
  "pt-PT": () => import("./content/waste/pt-PT.json"),
  "pt-BR": () => import("./content/waste/pt-BR.json"),
  "es-ES": () => import("./content/waste/es-ES.json"),
  "en-GB": () => import("./content/waste/en-GB.json"),
  "en-US": () => import("./content/waste/en-US.json"),
};

const cache = new Map<Locale, WasteContent>();

export async function loadWaste(locale: Locale): Promise<WasteContent> {
  const hit = cache.get(locale);
  if (hit) return hit;
  const content = (await loaders[locale]()).default as WasteContent;
  cache.set(locale, content);
  return content;
}
