/** Etiquetas (contém lactose, glúten...): calculadas dos ingredientes e editáveis à mão. */
import { Plus, X } from "lucide-react";
import { recipeTagKeys, type RecipeTag } from "@nutaveo/domain";
import type { MessageKey } from "@nutaveo/i18n";
import { api } from "@/api";
import { Card } from "@/components/form";
import { useT } from "@/i18n";
import type { EditorApi } from "./RecipeEditor";

export function Tags({ ctx }: { ctx: EditorApi }) {
  const t = useT();
  const { recipe, run } = ctx;
  const { auto, add, remove, final } = recipe.tags;
  const label = (k: RecipeTag) => t(`admin.rb.tag.${k}` as MessageKey);
  const save = (a: RecipeTag[], r: RecipeTag[]) => run(() => api("PUT", `/admin/recipes/${recipe.id}`, { tagsAdd: a, tagsRemove: r }));

  /** Tirar: se veio dos ingredientes, fica "tirada"; se foi juntada à mão, deixa de estar juntada. */
  const drop = (k: RecipeTag) => save(add.filter((x) => x !== k), auto.includes(k) ? [...remove, k] : remove);
  const put = (k: RecipeTag) => save(auto.includes(k) ? add : [...add, k], remove.filter((x) => x !== k));
  const available = recipeTagKeys.filter((k) => !final.includes(k));

  return (
    <Card title={t("admin.rb.tags")} hint={t("admin.rb.tagsHint")}>
      <div className="flex flex-wrap gap-2">
        {final.length === 0 ? <span className="text-sm text-muted-foreground">{t("admin.rb.tagsNone")}</span> : null}
        {final.map((k) => (
          <span key={k} className="flex items-center gap-1 rounded-full bg-primary/15 py-1 pl-3 pr-1.5 text-sm text-primary">
            {label(k)}
            <span className="text-xs opacity-70">{auto.includes(k) ? t("admin.rb.tagAuto") : t("admin.rb.tagManual")}</span>
            <button type="button" aria-label={t("admin.remove")} className="rounded-full p-0.5 hover:bg-primary/20" onClick={() => drop(k)}>
              <X className="size-3.5" />
            </button>
          </span>
        ))}
      </div>
      {available.length ? (
        <div className="flex flex-wrap gap-2">
          {available.map((k) => (
            <button key={k} type="button" className="flex items-center gap-1 rounded-full border border-dashed border-border px-3 py-1 text-sm text-muted-foreground hover:border-ring hover:text-foreground" onClick={() => put(k)}>
              <Plus className="size-3.5" /> {label(k)}
            </button>
          ))}
        </div>
      ) : null}
    </Card>
  );
}
