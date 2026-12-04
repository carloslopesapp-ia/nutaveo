/** Cinco caixas em destaque com o total do prato: energia, proteínas, hidratos, gordura e fibra (cada uma com o seu nome). */
import type { AdminRecipe, AnyNutrientKey } from "@nutaveo/domain";
import { nutrientUnit } from "@nutaveo/domain";
import type { MessageKey } from "@nutaveo/i18n";
import { useLocale, useT } from "@/i18n";

const keys: AnyNutrientKey[] = ["energyKcal", "proteinG", "carbsG", "fatG", "fiberG"];

export function Highlights({ recipe }: { recipe: AdminRecipe }) {
  const t = useT();
  const { locale } = useLocale();
  if (recipe.ingredients.length === 0) return null;
  const fmt = (v: number | null, key: AnyNutrientKey) => (v === null ? t("admin.rb.na") : `${new Intl.NumberFormat(locale, { maximumFractionDigits: v >= 100 ? 0 : 1 }).format(v)} ${nutrientUnit(key)}`);
  return (
    <section aria-label={t("admin.rb.highlights")} className="grid grid-cols-2 gap-3 md:grid-cols-5">
      {keys.map((k) => {
        const n = recipe.nutrition[k];
        const partial = n.missing > 0 && n.total !== null;
        return (
          <div key={k} className="flex flex-col gap-1 rounded-3xl bg-primary/10 p-4 ring-1 ring-primary/20">
            <span className="text-xs font-bold uppercase tracking-wide text-primary">{t(`admin.rb.nut.${k}` as MessageKey)}</span>
            <span className="font-heading text-2xl font-bold tabular-nums">
              {fmt(n.total, k)}
              {partial ? " *" : ""}
            </span>
            <span className="text-xs text-muted-foreground">
              {t("admin.rb.hlTotal")} · {fmt(n.perServing, k)} {t("admin.rb.hlPerServing")}
            </span>
          </div>
        );
      })}
    </section>
  );
}
