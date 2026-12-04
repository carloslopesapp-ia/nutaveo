/** Dificuldade em barras (1 a 5), como um sinal de rede: quanto mais barras cheias, mais difícil. */
import { difficultyLevels } from "@nutaveo/domain";
import { useT } from "@/i18n";

export function DifficultyBars({ level, onPick }: { level: number; onPick?: (n: number) => void }) {
  const t = useT();
  return (
    <div className="flex items-end gap-1" role={onPick ? "radiogroup" : "img"} aria-label={t("admin.rb.difficulty", { n: level })}>
      {difficultyLevels.map((n) => {
        const bar = <span className={`block w-2.5 rounded-sm ${n <= level ? "bg-primary" : "bg-muted"}`} style={{ height: 6 + n * 4 }} />;
        return onPick ? (
          <button key={n} type="button" role="radio" aria-checked={n === level} aria-label={String(n)} className="p-0.5" onClick={() => onPick(n)}>
            {bar}
          </button>
        ) : (
          <span key={n}>{bar}</span>
        );
      })}
    </div>
  );
}
