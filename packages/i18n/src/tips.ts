/**
 * Conteúdo do Módulo 12 (dicas alimentares), por idioma. Mesma ideia dos perigos alimentares:
 * cada edição tem as mesmas dicas, escritas para o idioma, e só se descarrega a do idioma da pessoa.
 * Os campos neutros (id, categoria, número da figura e unidade) são iguais em todos; um teste confirma.
 */
import type { Locale } from "./index";

export type TipFigure = { value: number; unit: "%" | "g" | "mg"; label: string };

export type TipEntry = {
  id: string;
  category: string;
  title: string;
  summary: string;
  body: string;
  tags: string[];
  /** Número em destaque (ex.: 90 % de água), quando a dica tem um. */
  figure?: TipFigure;
};

export type TipsContent = {
  /** Nome de cada categoria no idioma. */
  categories: Record<string, string>;
  tips: TipEntry[];
};

const loaders: Record<Locale, () => Promise<{ default: unknown }>> = {
  "pt-PT": () => import("./content/tips/pt-PT.json"),
  "pt-BR": () => import("./content/tips/pt-BR.json"),
  "es-ES": () => import("./content/tips/es-ES.json"),
  "en-GB": () => import("./content/tips/en-GB.json"),
  "en-US": () => import("./content/tips/en-US.json"),
};

const cache = new Map<Locale, TipsContent>();

/** Abre a edição do idioma (só descarrega o ficheiro desse idioma, uma vez). */
export async function loadTips(locale: Locale): Promise<TipsContent> {
  const hit = cache.get(locale);
  if (hit) return hit;
  const mod = await loaders[locale]();
  const content = mod.default as TipsContent;
  cache.set(locale, content);
  return content;
}
