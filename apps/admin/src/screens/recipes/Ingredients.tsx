/** Ingredientes: pesquisa só na tabela oficial do país da receita; quantidade + unidade; nome editável. */
import { useEffect, useState } from "react";
import { Loader2, Plus, RotateCcw, Trash2 } from "lucide-react";
import { densityOf, isLiquidUnit, preferredUnits, recipeFoodTable, suggestedUnitGrams, toGrams, type AdminFoodHit, type FoodTableSource, type IngredientUnit } from "@nutaveo/domain";
import type { MessageKey } from "@nutaveo/i18n";
import { api } from "@/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, Field, Select } from "@/components/form";
import { useT } from "@/i18n";
import { countryKey } from "./shared";
import type { EditorApi } from "./RecipeEditor";

const tableName: Partial<Record<FoodTableSource, string>> = { insa: "INSA", efsa: "EFSA", taco: "TACO", cofid: "CoFID", usda: "USDA" };
const unitKey = (u: IngredientUnit) => `admin.rb.unit.${u}` as MessageKey;
const num = (v: string) => Number(v.replace(",", "."));

function UnitSelect({ country, value, onChange, label }: { country: EditorApi["recipe"]["country"]; value: IngredientUnit; onChange: (u: IngredientUnit) => void; label: string }) {
  const t = useT();
  return (
    <Select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as IngredientUnit)}>
      {preferredUnits(country).map((u) => (
        <option key={u} value={u}>
          {t(unitKey(u))}
        </option>
      ))}
    </Select>
  );
}

export function Ingredients({ ctx, servings }: { ctx: EditorApi; servings: number }) {
  const t = useT();
  const { recipe, run } = ctx;
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<AdminFoodHit[] | null>(null);
  const [picked, setPicked] = useState<AdminFoodHit | null>(null);
  const [name, setName] = useState("");
  const [qty, setQty] = useState("");
  const [unit, setUnit] = useState<IngredientUnit>("g");
  const [unitG, setUnitG] = useState("");
  const table = tableName[recipeFoodTable(recipe.country)] ?? "";
  const grams = picked ? toGrams(num(qty) || 0, unit, densityOf(picked.name, picked.subject), num(unitG) || 0) : 0;

  useEffect(() => {
    if (picked || q.trim().length < 1) return setHits(null);
    let live = true;
    const timer = setTimeout(() => {
      api<{ foods: AdminFoodHit[] }>("GET", `/admin/foods?country=${recipe.country}&q=${encodeURIComponent(q.trim())}`).then(
        (r) => live && setHits(r.foods),
        () => live && setHits([]),
      );
    }, 150);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [q, recipe.country, picked]);

  function pick(h: AdminFoodHit) {
    setPicked(h);
    setName(h.name);
    // Óleos e azeites medem-se em líquido por defeito; o resto em gramas.
    const sug = suggestedUnitGrams(h.name);
    setUnit(sug > 0 ? "un" : densityOf(h.name, h.subject) < 1 ? "ml" : "g");
    setUnitG(sug > 0 ? String(sug) : "");
  }

  async function add() {
    if (!picked || !(num(qty) > 0) || (unit === "un" && !(num(unitG) > 0))) return;
    const body = { code: picked.code, qty: num(qty), unit, ...(unit === "un" ? { unitGrams: num(unitG) } : {}), label: name.trim() === picked.name ? "" : name.trim() };
    if (await run(() => api("POST", `/admin/recipes/${recipe.id}/ingredients`, body))) {
      setPicked(null);
      setName("");
      setQty("");
      setUnit("g");
      setUnitG("");
      setQ("");
      setHits(null);
    }
  }

  return (
    <Card title={t("admin.rb.ingredients")} hint={t("admin.rb.ingredientsHint", { country: t(countryKey(recipe.country)), table })}>
      {!picked ? (
        <Field label={t("admin.rb.searchFood", { table })}>
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("admin.rb.searchFoodPh")} autoComplete="off" />
        </Field>
      ) : (
        <div className="flex flex-col gap-3 rounded-2xl bg-muted/40 p-3">
          <p className="text-xs text-muted-foreground">{t("admin.rb.tableFood", { name: picked.name })}</p>
          <div className="grid gap-3 md:grid-cols-[1fr_6rem_11rem_auto] md:items-end">
            <Field label={t("admin.rb.nameLabel")}>
              <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
            </Field>
            <Field label={t("admin.rb.qty")}>
              <Input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} autoFocus />
            </Field>
            <Field label={t("admin.rb.unit")}>
              <UnitSelect country={recipe.country} value={unit} onChange={setUnit} label={t("admin.rb.unit")} />
            </Field>
            <Button onClick={add} disabled={!(num(qty) > 0) || !name.trim() || (unit === "un" && !(num(unitG) > 0))}>
              <Plus /> {t("admin.rb.add")}
            </Button>
          </div>
          {unit === "un" ? (
            <Field label={t("admin.rb.unitGrams")}>
              <Input className="w-32" inputMode="decimal" value={unitG} onChange={(e) => setUnitG(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
              <span className="text-xs text-muted-foreground">{t("admin.rb.unitGramsHint")}</span>
            </Field>
          ) : null}
          <p className="text-xs text-muted-foreground">{t("admin.rb.nameHint")}</p>
          {unit !== "g" && grams > 0 ? (
            <p className="text-xs text-muted-foreground">
              {t("admin.rb.gramsAbout", { g: grams })}{isLiquidUnit(unit) ? ` · ${t("admin.rb.gramsNote")}` : ""}
            </p>
          ) : null}
          <Button variant="ghost" size="sm" className="self-start" onClick={() => setPicked(null)}>
            <RotateCcw /> {t("admin.rb.pick")}
          </Button>
        </div>
      )}

      {!picked && hits ? (
        hits.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("admin.rb.noFood", { country: t(countryKey(recipe.country)) })}</p>
        ) : (
          <ul className="max-h-64 divide-y divide-border overflow-auto rounded-2xl ring-1 ring-border">
            {hits.map((h) => (
              <li key={h.code}>
                <button type="button" className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-accent" onClick={() => pick(h)}>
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
            <IngredientRow key={`${i.id}:${i.qty}:${i.unit}:${i.name}`} ctx={ctx} servings={servings} ing={i} />
          ))}
        </ul>
      )}
    </Card>
  );
}

function IngredientRow({ ctx, servings, ing }: { ctx: EditorApi; servings: number; ing: EditorApi["recipe"]["ingredients"][number] }) {
  const t = useT();
  const [name, setName] = useState(ing.name);
  const [qty, setQty] = useState(String(ing.qty));
  const [ug, setUg] = useState(String(ing.unitGrams || ""));
  const [busy, setBusy] = useState(false);
  const per = Math.round((ing.grams / Math.max(1, servings)) * 10) / 10;

  async function save(patch: { qty?: number; unit?: IngredientUnit; unitGrams?: number; label?: string }) {
    setBusy(true);
    await ctx.run(() => api("PUT", `/admin/recipes/${ctx.recipe.id}/ingredients/${ing.id}`, patch));
    setBusy(false);
  }
  // Ao passar para "un" é preciso um peso por unidade: usa o sugerido (ex.: ovo) ou 100 g, e fica visível para corrigir.
  const changeUnit = (u: IngredientUnit) => {
    if (u !== "un") return void save({ unit: u });
    const w = ing.unitGrams > 0 ? ing.unitGrams : suggestedUnitGrams(ing.foodName) || 100;
    setUg(String(w));
    void save({ unit: u, unitGrams: w });
  };
  const commitName = () => {
    const v = name.trim();
    if (!v) return setName(ing.name);
    if (v !== ing.name) void save({ label: v });
  };
  const commitQty = () => {
    const v = num(qty);
    if (!(v > 0) || v === ing.qty) return setQty(String(ing.qty));
    void save({ qty: v });
  };
  const blurOnEnter = (e: React.KeyboardEvent) => e.key === "Enter" && (e.target as HTMLInputElement).blur();

  return (
    <li className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
      <div className="min-w-48 flex-1">
        <Input className="h-8" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} onBlur={commitName} onKeyDown={blurOnEnter} aria-label={t("admin.rb.nameLabel")} />
        <span className="mt-1 block text-xs text-muted-foreground">
          {ing.label ? `${t("admin.rb.tableFood", { name: ing.foodName })} · ` : ""}
          {t("admin.rb.gramsAbout", { g: ing.grams })} · {t("admin.rb.perPerson", { g: per })}
          {ing.energyKcal != null ? ` · ${ing.energyKcal} kcal` : ""}
        </span>
      </div>
      <div className="flex items-center gap-1">
        <Input className="h-8 w-20 text-right" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} onBlur={commitQty} onKeyDown={blurOnEnter} aria-label={t("admin.rb.qty")} />
        <UnitSelect country={ctx.recipe.country} value={ing.unit} onChange={changeUnit} label={t("admin.rb.unit")} />
        {ing.unit === "un" ? <Input className="h-8 w-20 text-right" inputMode="decimal" value={ug} onChange={(e) => setUg(e.target.value)} onBlur={() => num(ug) > 0 && num(ug) !== ing.unitGrams ? void save({ unitGrams: num(ug) }) : setUg(String(ing.unitGrams))} onKeyDown={blurOnEnter} aria-label={t("admin.rb.unitGrams")} title={t("admin.rb.unitGrams")} /> : null}
        {busy ? <Loader2 className="size-4 animate-spin" /> : null}
      </div>
      <Button variant="ghost" size="icon-sm" aria-label={t("admin.remove")} onClick={() => ctx.run(() => api("DELETE", `/admin/recipes/${ctx.recipe.id}/ingredients/${ing.id}`))}>
        <Trash2 />
      </Button>
    </li>
  );
}
