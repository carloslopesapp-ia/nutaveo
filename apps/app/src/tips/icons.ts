import { Banana, CircleDot, CookingPot, Droplets, Egg, Lightbulb, Milk, Refrigerator, ShoppingBasket, Sprout, Wheat, type LucideIcon } from "lucide-react";

/** O domínio guarda só o nome do ícone Lucide; aqui está a tabela de nomes. */
const icons: Record<string, LucideIcon> = { Banana, CircleDot, CookingPot, Droplets, Egg, Milk, Refrigerator, ShoppingBasket, Sprout, Wheat };

export const tipIcon = (name: string): LucideIcon => icons[name] ?? Lightbulb;
