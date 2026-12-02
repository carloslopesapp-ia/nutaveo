import type { LucideIcon } from "lucide-react";
import { BookOpen, Droplet, Dumbbell, FlaskConical, Lightbulb, Recycle, Salad, ShoppingCart, TriangleAlert, UtensilsCrossed } from "lucide-react";
import type { MessageKey } from "@nutaveo/i18n";

/**
 * Registo central dos módulos da Nutaveo (ver projeto-contexto.md).
 * Cada módulo novo liga-se aqui: o menu lê esta lista.
 * `ready: false` mostra "Em breve" até o módulo estar construído.
 * Ícones: Lucide (traço 2 px, como pede o design system; sem emojis).
 */
export type AppModule = { id: string; number: number; label: MessageKey; icon: LucideIcon; ready: boolean };

export const modules: AppModule[] = [
  { id: "plate", number: 3, label: "module.plate", icon: UtensilsCrossed, ready: false },
  { id: "supermarket", number: 4, label: "module.supermarket", icon: ShoppingCart, ready: false },
  { id: "recipes", number: 5, label: "module.recipes", icon: Salad, ready: false },
  { id: "dictionary", number: 6, label: "module.dictionary", icon: BookOpen, ready: false },
  { id: "waste", number: 7, label: "module.waste", icon: Recycle, ready: false },
  { id: "diabetes", number: 8, label: "module.diabetes", icon: Droplet, ready: false },
  { id: "exercise", number: 9, label: "module.exercise", icon: Dumbbell, ready: false },
  { id: "hazards", number: 10, label: "module.hazards", icon: TriangleAlert, ready: false },
  { id: "additives", number: 11, label: "module.additives", icon: FlaskConical, ready: false },
  { id: "tips", number: 12, label: "module.tips", icon: Lightbulb, ready: false },
];
