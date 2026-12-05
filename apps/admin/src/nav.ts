/**
 * Menu do painel. Cada módulo novo entra aqui (como `apps/app/src/modules.ts` na app).
 * Rotas por "#/" para o Worker de ficheiros estáticos não precisar de regras.
 */
import type { MessageKey } from "@nutaveo/i18n";
import type { MediaKind } from "@nutaveo/domain";
import { BookOpen, ChefHat, Dumbbell, FlaskConical, House, Lightbulb, Recycle, ShieldAlert, Table2, Users, Wallet, type LucideIcon } from "lucide-react";

export type Page = { path: string; title: MessageKey; media?: MediaKind; screen?: "recipes" | "categories" | "meals" | "tags" | "stores" | "exercises" | "exerciseCategories" | "exerciseEquipment" };
export type Section = { key: string; title: MessageKey; icon: LucideIcon; pages: Page[] };

/** Grupo "Conteúdos": secções com submenus. Sem páginas = "em breve". */
export const contentSections: Section[] = [
  {
    key: "recipes",
    title: "admin.recipes",
    icon: ChefHat,
    pages: [
      { path: "recipes/list", title: "admin.rb.menuList", screen: "recipes" },
      { path: "recipes/categories", title: "admin.rb.menuCategories", screen: "categories" },
      { path: "recipes/meals", title: "admin.rb.menuMeals", screen: "meals" },
      { path: "recipes/tags", title: "admin.rb.menuTags", screen: "tags" },
      { path: "recipes/stores", title: "admin.rb.menuStores", screen: "stores" },
      { path: "recipes/media", title: "admin.media", media: "recipes" },
    ],
  },
  {
    key: "exercises",
    title: "admin.exercises",
    icon: Dumbbell,
    pages: [
      { path: "exercises/list", title: "admin.ex.menuList", screen: "exercises" },
      { path: "exercises/categories", title: "admin.rb.menuCategories", screen: "exerciseCategories" },
      { path: "exercises/equipment", title: "admin.ex.menuEquipment", screen: "exerciseEquipment" },
      { path: "exercises/media", title: "admin.media", media: "exercises" },
    ],
  },
  { key: "waste", title: "admin.waste", icon: Recycle, pages: [{ path: "waste/media", title: "admin.media", media: "waste" }] },
  { key: "tips", title: "admin.tips", icon: Lightbulb, pages: [] },
  { key: "dictionary", title: "admin.dictionary", icon: BookOpen, pages: [] },
  { key: "hazards", title: "admin.hazards", icon: ShieldAlert, pages: [] },
  { key: "additives", title: "admin.additives", icon: FlaskConical, pages: [] },
];

/** Grupo "Consulta": atalhos simples (como "Projects" no bloco sidebar-07). */
export const lookupLinks: { key: string; title: MessageKey; icon: LucideIcon }[] = [
  { key: "food-tables", title: "admin.foodTables", icon: Table2 },
  { key: "users", title: "admin.users", icon: Users },
  { key: "payments", title: "admin.payments", icon: Wallet },
];

export const homeIcon = House;

/** O que está no endereço: secção + página, ou "em breve". */
export function resolve(path: string): { section?: Section; page?: Page; soon?: MessageKey } {
  // O editor de uma receita (ou de um exercício) vive dentro da Lista da sua secção.
  for (const key of ["recipes", "exercises"]) {
    if (path.startsWith(`${key}/edit/`)) {
      const section = contentSections.find((s) => s.key === key)!;
      return { section, page: section.pages[0] };
    }
  }
  for (const s of contentSections) {
    const page = s.pages.find((p) => p.path === path);
    if (page) return { section: s, page };
    if (path === s.key) return { section: s, soon: s.title };
  }
  const link = lookupLinks.find((l) => l.key === path);
  if (link) return { soon: link.title };
  return {};
}
