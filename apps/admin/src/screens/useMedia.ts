/** Lista de molduras de um tipo de conteúdo, com os títulos no idioma do painel. */
import { useCallback, useEffect, useState } from "react";
import type { AdminExerciseListItem, AdminMediaResponse, MediaKind } from "@nutaveo/domain";
import type { Locale } from "@nutaveo/i18n";
import { loadRecipes } from "@nutaveo/i18n/recipes";
import { loadWaste } from "@nutaveo/i18n/waste";
import { api } from "@/api";

export async function loadTitles(kind: MediaKind, locale: Locale): Promise<Record<string, string>> {
  const pick = (o: Record<string, { title: string }>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.title]));
  if (kind === "recipes") return pick((await loadRecipes(locale)).recipes);
  if (kind === "exercises") {
    // Os exercícios estão na base de dados (painel > Exercícios).
    const r = await api<{ exercises: AdminExerciseListItem[] }>("GET", `/admin/exercises?locale=${locale}`);
    return Object.fromEntries(r.exercises.map((e) => [e.slug, e.title]));
  }
  return pick((await loadWaste(locale)).articles);
}

export function useMedia(kind: MediaKind, locale: Locale) {
  const [data, setData] = useState<AdminMediaResponse | null>(null);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [error, setError] = useState(false);
  const reload = useCallback(() => {
    setError(false);
    api<AdminMediaResponse>("GET", `/admin/media/${kind}`).then(setData, () => setError(true));
  }, [kind]);
  useEffect(() => {
    setData(null);
    reload();
  }, [reload]);
  useEffect(() => {
    loadTitles(kind, locale).then(setTitles, () => setTitles({}));
  }, [kind, locale]);
  return { data, titles, error, reload };
}
