import { Atom, Bug, CalendarClock, Droplets, Fish, Flame, Ham, Leaf, Repeat, Siren, Skull, Sprout, TestTubes, Thermometer, TriangleAlert, Waves, Worm, type LucideIcon } from "lucide-react";

/** O conteúdo guarda só o nome do ícone Lucide; aqui está a tabela de nomes. */
const icons: Record<string, LucideIcon> = {
  Atom, Bug, CalendarClock, Droplets, Fish, Flame, Ham, Leaf, Repeat, Siren, Skull, Sprout, TestTubes, Thermometer, Waves, Worm,
};

export const hazardIcon = (name: string): LucideIcon => icons[name] ?? TriangleAlert;
