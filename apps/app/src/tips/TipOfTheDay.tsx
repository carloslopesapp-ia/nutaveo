import { ChevronRight, Lightbulb } from "lucide-react";
import { tipOfTheDay } from "@nutaveo/domain";
import { useT } from "../i18n";
import { useTips } from "./useTips";

/** Cartão do ecrã Início: a dica do dia (a mesma para toda a gente, escolhida pela data). */
export function TipOfTheDay({ onOpen }: { onOpen: (id: string) => void }) {
  const t = useT();
  const { content } = useTips();
  if (!content) return null;
  const tip = content.tips.find((x) => x.id === tipOfTheDay(new Date(), content.tips.map((x) => x.id)));
  if (!tip) return null;
  return (
    <button type="button" className="tip-today" onClick={() => onOpen(tip.id)}>
      <span className="related-icon" aria-hidden="true">
        <Lightbulb size={22} strokeWidth={2} />
      </span>
      <span className="grow">
        <span className="small">{t("tips.today")}</span>
        <strong>{tip.title}</strong>
        <span className="small">{tip.summary}</span>
      </span>
      <ChevronRight size={18} aria-hidden="true" />
    </button>
  );
}
