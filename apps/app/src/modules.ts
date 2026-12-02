import type { MessageKey } from "@nutaveo/i18n";

/**
 * Registo central dos módulos da Nutaveo (ver projeto-contexto.md).
 * Cada módulo novo liga-se aqui: o menu lê esta lista.
 * `ready: false` mostra "Em breve" até o módulo estar construído.
 */
export type AppModule = { id: string; number: number; label: MessageKey; icon: string; ready: boolean };

export const modules: AppModule[] = [
  { id: "plate", number: 3, label: "module.plate", icon: "🍽️", ready: false },
  { id: "supermarket", number: 4, label: "module.supermarket", icon: "🛒", ready: false },
  { id: "recipes", number: 5, label: "module.recipes", icon: "🥗", ready: false },
  { id: "dictionary", number: 6, label: "module.dictionary", icon: "📖", ready: false },
  { id: "waste", number: 7, label: "module.waste", icon: "♻️", ready: false },
  { id: "diabetes", number: 8, label: "module.diabetes", icon: "🩸", ready: false },
  { id: "exercise", number: 9, label: "module.exercise", icon: "🏃", ready: false },
  { id: "hazards", number: 10, label: "module.hazards", icon: "⚠️", ready: false },
  { id: "additives", number: 11, label: "module.additives", icon: "🧪", ready: false },
  { id: "tips", number: 12, label: "module.tips", icon: "💡", ready: false },
];
