/**
 * Conteúdo do Módulo 9 (exercício em casa), por idioma: título, resumo, passos e um cuidado.
 *
 * Analogia: o ficheiro de fichas de treino tem cinco edições. Os números (séries, repetições, tempo, material)
 * vêm de @nutaveo/domain e são iguais em todas; aqui só estão as palavras. Só se descarrega a edição do idioma da pessoa.
 */
import type { Locale } from "./index";

export type ExerciseText = { title: string; summary: string; steps: string[]; care?: string };
export type ExercisesContent = { exercises: Record<string, ExerciseText> };

const loaders: Record<Locale, () => Promise<{ default: unknown }>> = {
  "pt-PT": () => import("./content/exercises/pt-PT.json"),
  "pt-BR": () => import("./content/exercises/pt-BR.json"),
  "es-ES": () => import("./content/exercises/es-ES.json"),
  "en-GB": () => import("./content/exercises/en-GB.json"),
  "en-US": () => import("./content/exercises/en-US.json"),
};

const cache = new Map<Locale, ExercisesContent>();

export async function loadExercises(locale: Locale): Promise<ExercisesContent> {
  const hit = cache.get(locale);
  if (hit) return hit;
  const content = (await loaders[locale]()).default as ExercisesContent;
  cache.set(locale, content);
  return content;
}
