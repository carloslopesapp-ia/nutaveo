/** Ingredientes: pesquisa só na tabela oficial do país da receita, depois as gramas. */
import { useEffect, useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { recipeFoodTable, type AdminFoodHit, type FoodTableSource } from "@nutaveo/domain";
import { api } from "@/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, Field } from "@/components/form";
import { useT } from "@/i18n";
import { countryKey } from "./shared";
import type { EditorApi } from "./RecipeEditor";

const tableName: Partial<Record<FoodTableSource, string>> = { insa: "INSA", efsa: "EFSA", taco: "TACO", cofid: "CoFID", usda: "USDA" };

export function Ingredients({ ctx, servings }: { ctx: EditorApi; servings: number }) {
  const t = useT();
  const { recipe, run } = ctx;
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<AdminFoodHit[] | null>(null);
  const [picked, setPicked] = useState<AdminFoodHit | null>(null);
  const [grams, setGrams] = useState("");
  const table = tableName[recipeFoodTable(recipe.country)] ?? "";

  useEffect(() => {
    if (q.trim().length < 2) return setHits(null);
    let live = true;
    const timer = setTimeout(() => {
      api<{ foods: AdminFoodHit[] }>("GET", `/admin/foods?country=${recipe.country}&q=${encodeURIComponent(q.trim())}`).then(
        (r) => live && setHits(r.foods),
        () => live && setHits([]),
      );
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [q, recipe.country]);

  async function add() {
    const g = Number(grams.replace(",", "."));
    if (!picked || !(g > 0)) return;
    if (await run(() => api("POST", `/admin/recipes/${recipe.id}/ingredients`, { code: picked.code, grams: g }))) {
      setPicked(null);
      setGrams("");
      setQ("");
      setHits(null);
    }
  }

  return (
    <Card title={t("admin.rb.ingredients")} hint={t("admin.rb.ingredientsHint", { country: t(countryKey(recipe.country)), table })}>
      <div className="grid gap-3 md:grid-cols-[1fr_9rem_auto] md:items-end">
        <Field label={t("admin.rb.searchFood", { table })}>
          <Input value={picked ? picked.name : q} onChange={(e) => (setPicked(null), setQ(e.target.value))} placeholder={t("admin.rb.searchFoodPh")} />
        </Field>
        <Field label={t("admin.rb.grams")}>
          <Input inputMode="decimal" value={grams} onChange={(e) => setGrams(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
        </Field>
        <Button onClick={add} disabled={!picked || !(Number(grams.replace(",", ".")) > 0)}>
          <Plus /> {t("admin.rb.add")}
        </Button>
      </div>

      {!picked && hits ? (
        hits.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("admin.rb.noFood", { country: t(countryKey(recipe.country)) })}</p>
        ) : (
          <ul className="max-h-64 divide-y divide-border overflow-auto rounded-2xl ring-1 ring-border">
            {hits.map((h) => (
              <li key={h.code}>
                <button type="button" className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-accent" onClick={() => setPicked(h)}>
                  <span>{h.name}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{h.energyKcal != null ? `${Math.round(h.energyKcal)} kcal/100 g` : "—"}</span>
                </button>
              </li>
            ))}
          </ul>
        )
      ) : null}

      {recipe.ingredients.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("admin.rb.noIngredients")}</p>
      ) : (
        <ul className="divide-y divide-border rounded-2xl ring-1 ring-border">
          {recipe.ingredients.map((i) => (
            <IngredientRow key={`${i.id}:${i.grams}`} ctx={ctx} servings={servings} ing={i} />
          ))}
        </ul>
      )}
    </Card>
  );
}

function IngredientRow({ ctx, servings, ing }: { ctx: EditorApi; servings: number; ing: EditorApi["recipe"]["ingredients"][number] }) {
  const t = useT();
  const [g, setG] = useState(String(ing.grams));
  const [busy, setBusy] = useState(false);
  const per = Math.round((ing.grams / Math.max(1, servings)) * 10) / 10;
  async function commit() {
    const v = Number(g.replace(",", "."));
    if (!(v > 0) || v === ing.grams) return setG(String(ing.grams));
    setBusy(true);
    await ctx.run(() => api("PUT", `/admin/recipes/${ctx.recipe.id}/ingredients/${ing.id}`, { grams: v }));
    setBusy(false);
  }
  return (
    <li className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
      <span className="min-w-0 flex-1">
        {ing.name}
        <span className="block text-xs text-muted-foreground">
          {t("admin.rb.perPerson", { g: per })}
          {ing.energyKcal != null ? ` · ${ing.energyKcal} kcal` : ""}
        </span>
      </span>
      <div className="flex items-center gap-1">
        <Input className="h-8 w-24 text-right" inputMode="decimal" value={g} onChange={(e) => setG(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} aria-label={t("admin.rb.grams")} />
        <span className="text-xs text-muted-foreground">g</span>
        {busy ? <Loader2 className="size-4 animate-spin" /> : null}
      </div>
      <Button variant="ghost" size="icon-sm" aria-label={t("admin.remove")} onClick={() => ctx.run(() => api("DELETE", `/admin/recipes/${ctx.recipe.id}/ingredients/${ing.id}`))}>
        <Trash2 />
      </Button>
    </li>
  );
}
