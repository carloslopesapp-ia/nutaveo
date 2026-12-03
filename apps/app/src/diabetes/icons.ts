import { BookOpen, Droplet, HeartPulse, Salad, type LucideIcon } from "lucide-react";

/** O domínio guarda só o nome do ícone Lucide; aqui está a tabela de nomes. */
const icons: Record<string, LucideIcon> = { BookOpen, HeartPulse, Salad };

export const diabetesIcon = (name: string): LucideIcon => icons[name] ?? Droplet;
