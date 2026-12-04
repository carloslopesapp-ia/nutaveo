/** Temperos: nome escrito à mão e a medida ao lado (pitada, q.b., dentes...). Não entram nas contas nutricionais. */
import { useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { RECIPE_LIMITS_ADMIN, type AdminSeasoning, type IngredientUnit } from "@nutaveo/domain";
import { api } from "@/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/form";
import { useT } from "@/i18n";
import type { EditorApi } from "./RecipeEditor";
import { UnitSelect } from "./UnitSelect";

const num = (v: string) => Number(v.replace(",", "."));

export function Seasonings({ ctx }: { ctx: EditorApi }) {
  const t = useT();
  const { recipe, run } = ctx;
  const [name, setName] = useState("");
  const [qty, setQty] = useState("");
  const [unit, setUnit] = useState<IngredientUnit>("qb");
  const valid = name.trim().length > 0 && (unit === "qb" || num(qty) > 0);

  async function add() {
    if (!valid) return;
    if (await run(() => api("POST", `/admin/recipes/${recipe.id}/seasonings`, { name: name.trim(), unit, ...(unit === "qb" ? {} : { qty: num(qty) }) }))) {
      setName("");
      setQty("");
      setUnit("qb");
    }
  }

  return (
    <Card title={t("admin.rb.seasonings")} hint={t("admin.rb.seasoningsHint")}>
      <div className="grid gap-3 md:grid-cols-[1fr_6rem_11rem_auto] md:items-end">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-xs font-medium text-muted-foreground">{t("admin.rb.seasoningName")}</span>
          <Input value={name} maxLength={RECIPE_LIMITS_ADMIN.seasoningNameMax} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder={t("admin.rb.seasoningPh")} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-xs font-medium text-muted-foreground">{t("admin.rb.qty")}</span>
          <Input inputMode="decimal" value={unit === "qb" ? "" : qty} disabled={unit === "qb"} onChange={(e) => setQty(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-xs font-medium text-muted-foreground">{t("admin.rb.unit")}</span>
          <UnitSelect country={recipe.country} value={unit} onChange={setUnit} label={t("admin.rb.unit")} withQb />
        </label>
        <Button onClick={add} disabled={!valid}>
          <Plus /> {t("admin.rb.add")}
        </Button>
      </div>
      {recipe.seasonings.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("admin.rb.noSeasonings")}</p>
      ) : (
        <ul className="divide-y divide-border rounded-2xl ring-1 ring-border">
          {recipe.seasonings.map((s) => (
            <SeasoningRow key={`${s.id}:${s.name}:${s.qty}:${s.unit}`} ctx={ctx} item={s} />
          ))}
        </ul>
      )}
    </Card>
  );
}

function SeasoningRow({ ctx, item }: { ctx: EditorApi; item: AdminSeasoning }) {
  const t = useT();
  const [name, setName] = useState(item.name);
  const [qty, setQty] = useState(item.qty ? String(item.qty) : "");
  const [busy, setBusy] = useState(false);
  const url = `/admin/recipes/${ctx.recipe.id}/seasonings/${item.id}`;

  async function save(patch: { name?: string; qty?: number; unit?: IngredientUnit }) {
    setBusy(true);
    await ctx.run(() => api("PUT", url, patch));
    setBusy(false);
  }
  const commitName = () => {
    const v = name.trim();
    if (!v) return setName(item.name);
    if (v !== item.name) void save({ name: v });
  };
  const commitQty = () => {
    const v = num(qty);
    if (!(v > 0) || v === item.qty) return setQty(item.qty ? String(item.qty) : "");
    void save({ qty: v });
  };
  // Passar de q.b. para uma medida pede uma quantidade (1 por defeito, fácil de corrigir).
  const changeUnit = (u: IngredientUnit) => void save(u === "qb" ? { unit: u } : { unit: u, qty: item.qty > 0 ? item.qty : 1 });
  const blurOnEnter = (e: React.KeyboardEvent) => e.key === "Enter" && (e.target as HTMLInputElement).blur();

  return (
    <li className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
      <Input className="h-8 min-w-48 flex-1" value={name} maxLength={RECIPE_LIMITS_ADMIN.seasoningNameMax} onChange={(e) => setName(e.target.value)} onBlur={commitName} onKeyDown={blurOnEnter} aria-label={t("admin.rb.seasoningName")} />
      <div className="flex items-center gap-1">
        {item.unit === "qb" ? null : <Input className="h-8 w-20 text-right" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} onBlur={commitQty} onKeyDown={blurOnEnter} aria-label={t("admin.rb.qty")} />}
        <UnitSelect country={ctx.recipe.country} value={item.unit} onChange={changeUnit} label={t("admin.rb.unit")} withQb />
        {busy ? <Loader2 className="size-4 animate-spin" /> : null}
      </div>
      <Button variant="ghost" size="icon-sm" aria-label={t("admin.remove")} onClick={() => ctx.run(() => api("DELETE", url))}>
        <Trash2 />
      </Button>
    </li>
  );
}
