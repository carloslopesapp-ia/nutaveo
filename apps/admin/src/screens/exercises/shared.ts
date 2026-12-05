import { useEffect, useState } from "react";
import type { AdminCategory, AdminEquipment, AdminExerciseCategory, AgeGroup, ExerciseLevel } from "@nutaveo/domain";
import type { MessageKey } from "@nutaveo/i18n";
import { api } from "@/api";
import { useLocale } from "@/i18n";

export const ageKey = (a: AgeGroup) => `exercise.age.${a}` as MessageKey;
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

/** Material (cadeira, fita elástica...), no idioma do painel. `label(slug)` dá o nome de um código. */
export function useExerciseEquipment() {
  const { locale } = useLocale();
  const [equipment, setEquipment] = useState<AdminEquipment[]>([]);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    api<{ equipment: AdminEquipment[] }>("GET", "/admin/exercise-equipment").then((r) => setEquipment(r.equipment), () => {});
  }, [tick]);
  const name = (c: { names: Record<string, string>; slug: string }) => c.names[locale] ?? c.slug;
  const label = (slug: string) => {
    const q = equipment.find((x) => x.slug === slug);
    return q ? name(q) : slug;
  };
  const asCategories: AdminCategory[] = equipment.map((c) => ({ id: c.id, slug: c.slug, names: c.names as AdminCategory["names"], position: c.position, recipeCount: c.exerciseCount }));
  return { equipment, asCategories, name, label, reload: () => setTick((n) => n + 1) };
}
