import { useEffect, useState } from "react";
import type { AdminCategory, AdminExerciseCategory, AgeGroup, Equipment, ExerciseLevel } from "@nutaveo/domain";
import type { MessageKey } from "@nutaveo/i18n";
import { api } from "@/api";
import { useLocale } from "@/i18n";

export const ageKey = (a: AgeGroup) => `exercise.age.${a}` as MessageKey;
export const equipKey = (e: Equipment) => `exercise.equip.${e}` as MessageKey;
export const levelKey = (l: ExerciseLevel) => `exercise.level.${l}` as MessageKey;

/** Categorias dos exercícios, no idioma do painel. `asCategories` serve o ecrã partilhado com as receitas. */
export function useExerciseCategories() {
  const { locale } = useLocale();
  const [categories, setCategories] = useState<AdminExerciseCategory[]>([]);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    api<{ categories: AdminExerciseCategory[] }>("GET", "/admin/exercise-categories").then((r) => setCategories(r.categories), () => {});
  }, [tick]);
  const name = (c: { names: Record<string, string>; slug: string }) => c.names[locale] ?? c.slug;
  const asCategories: AdminCategory[] = categories.map((c) => ({ id: c.id, slug: c.slug, names: c.names as AdminCategory["names"], position: c.position, recipeCount: c.exerciseCount }));
  return { categories, asCategories, name, reload: () => setTick((n) => n + 1) };
}
