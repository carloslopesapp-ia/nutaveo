/** Valores nutricionais: receita inteira e por porção, o mais completos possível (vitaminas, gorduras, minerais). */
import { nutrientLayout, nutrientUnit, type AdminRecipe, type AnyNutrientKey } from "@nutaveo/domain";
import type { MessageKey } from "@nutaveo/i18n";
import { Card } from "@/components/form";
import { useLocale, useT } from "@/i18n";

export function Nutrition({ recipe }: { recipe: AdminRecipe }) {
  const t = useT();
  const { locale } = useLocale();
  const fmt = (v: number | null, key: AnyNutrientKey) =>
    v === null ? t("admin.rb.na") : `${new Intl.NumberFormat(locale, { maximumFractionDigits: v >= 100 ? 0 : v >= 10 ? 1 : 2 }).format(v)} ${nutrientUnit(key)}`;
  const n = recipe.nutrition;
  if (recipe.ingredients.length === 0)
    return (
      <Card title={t("admin.rb.nutrition")}>
        <p className="text-sm text-muted-foreground">{t("admin.rb.nutritionEmpty")}</p>
      </Card>
    );
  return (
    <Card title={t("admin.rb.nutrition")} hint={t("admin.rb.nutritionHint", { n: recipe.servings })}>
      <div className="grid gap-4 lg:grid-cols-2">
        {nutrientLayout.map((g) => (
          <div key={g.group} className="overflow-hidden rounded-2xl ring-1 ring-border">
            <div className="bg-secondary px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-secondary-foreground">{t(`admin.rb.nutGroup.${g.group}` as MessageKey)}</div>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-muted-foreground">
                  <th className="px-3 py-1 text-left font-normal" />
                  <th className="px-3 py-1 text-right font-normal">{t("admin.rb.perServing")}</th>
                  <th className="px-3 py-1 text-right font-normal">{t("admin.rb.total")}</th>
                </tr>
              </thead>
              <tbody>
                {g.keys.map((k) => (
                  <tr key={k} className="border-t border-border">
                    <td className="px-3 py-1">{t(`admin.rb.nut.${k}` as MessageKey)}</td>
                    <td className="px-3 py-1 text-right tabular-nums">{fmt(n[k].perServing, k)}</td>
                    <td className="px-3 py-1 text-right tabular-nums text-muted-foreground" title={n[k].missing > 0 && n[k].total !== null ? t("admin.rb.missingHint", { n: n[k].missing }) : undefined}>
                      {fmt(n[k].total, k)}
                      {n[k].missing > 0 && n[k].total !== null ? " *" : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">{t("admin.rb.nutritionNote")}</p>
    </Card>
  );
}
