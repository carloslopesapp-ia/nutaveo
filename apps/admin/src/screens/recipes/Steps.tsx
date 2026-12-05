/** Listas de texto da receita (modo de preparo, benefícios, substituições): criar, editar, apagar e mudar de ordem. */
import { useState } from "react";
import { ArrowDown, ArrowUp, Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { RECIPE_LIMITS_ADMIN, type RecipeListKind } from "@nutaveo/domain";
import { api } from "@/api";
import { Button } from "@/components/ui/button";
import { Card, Textarea } from "@/components/form";
import { useT } from "@/i18n";
import type { EditorApi } from "./RecipeEditor";

const TEXTS = {
  step: { list: "steps", title: "admin.rb.steps", hint: "admin.rb.stepsHint", none: "admin.rb.noSteps", ph: "admin.rb.stepPh", add: "admin.rb.addStep" },
  benefit: { list: "benefits", title: "admin.rb.benefits", hint: "admin.rb.benefitsHint", none: "admin.rb.noBenefits", ph: "admin.rb.benefitPh", add: "admin.rb.addBenefit" },
  substitution: { list: "substitutions", title: "admin.rb.subs", hint: "admin.rb.subsHint", none: "admin.rb.noSubs", ph: "admin.rb.subPh", add: "admin.rb.addSub" },
} as const;

export function Steps({ ctx, kind = "step" }: { ctx: EditorApi; kind?: RecipeListKind }) {
  const t = useT();
  const { recipe, run } = ctx;
  const k = TEXTS[kind];
  const items = recipe[k.list];
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const base = `/admin/recipes/${recipe.id}`;

  async function add() {
    if (text.trim() && (await run(() => api("POST", `${base}/steps`, { text, kind })))) setText("");
  }
  const move = (i: number, d: -1 | 1) => {
    const ids = items.map((s) => s.id);
    [ids[i], ids[i + d]] = [ids[i + d]!, ids[i]!];
    return run(() => api("PUT", `${base}/steps-order`, { ids, kind }));
  };

  return (
    <Card title={t(k.title)} hint={t(k.hint)}>
      {items.length === 0 ? <p className="text-sm text-muted-foreground">{t(k.none)}</p> : null}
      <ol className="flex flex-col gap-2">
        {items.map((s, i) => (
          <li key={s.id} className="flex gap-3 rounded-2xl p-3 ring-1 ring-border">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{i + 1}</span>
            {editing?.id === s.id ? (
              <div className="flex flex-1 flex-col gap-2">
                <Textarea value={editing.text} maxLength={RECIPE_LIMITS_ADMIN.stepMax} onChange={(e) => setEditing({ id: s.id, text: e.target.value })} />
                <div className="flex gap-2">
                  <Button size="sm" disabled={!editing.text.trim()} onClick={async () => (await run(() => api("PUT", `${base}/steps/${s.id}`, { text: editing.text }))) && setEditing(null)}>
                    <Check /> {t("admin.rb.save")}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                    <X /> {t("admin.rb.cancel")}
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <p className="flex-1 whitespace-pre-wrap text-sm">{s.text}</p>
                <div className="flex shrink-0 items-start gap-0.5">
                  <Button variant="ghost" size="icon-sm" aria-label={t("admin.rb.up")} disabled={i === 0} onClick={() => move(i, -1)}>
                    <ArrowUp />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label={t("admin.rb.down")} disabled={i === items.length - 1} onClick={() => move(i, 1)}>
                    <ArrowDown />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label={t("admin.rb.edit")} onClick={() => setEditing({ id: s.id, text: s.text })}>
                    <Pencil />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label={t("admin.remove")} onClick={() => run(() => api("DELETE", `${base}/steps/${s.id}`))}>
                    <Trash2 />
                  </Button>
                </div>
              </>
            )}
          </li>
        ))}
      </ol>
      <div className="flex flex-col gap-2">
        <Textarea value={text} maxLength={RECIPE_LIMITS_ADMIN.stepMax} placeholder={t(k.ph)} onChange={(e) => setText(e.target.value)} />
        <div>
          <Button onClick={add} disabled={!text.trim()}>
            <Plus /> {t(k.add)}
          </Button>
        </div>
      </div>
    </Card>
  );
}
