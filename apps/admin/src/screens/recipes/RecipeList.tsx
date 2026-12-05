/** Lista de receitas por país + criar uma nova (país, categoria, título e porções antes de tudo). */
import { useEffect, useMemo, useState } from "react";
import { ImageOff, Loader2, Plus } from "lucide-react";
import type { AdminRecipeListItem, Country } from "@nutaveo/domain";
import { API_URL, api } from "@/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, Field, Select } from "@/components/form";
import { useT } from "@/i18n";
import { countries, countryKey, useCategories, useErrorText, useMeals } from "./shared";
import { DifficultyBars } from "./DifficultyBars";

export function RecipeList() {
  const t = useT();
  const errText = useErrorText();
  const { categories, name } = useCategories();
  const { meals, name: mealName } = useMeals();
  const [country, setCountry] = useState<string>("");
  const [category, setCategory] = useState("");
  const [meal, setMeal] = useState("");
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [items, setItems] = useState<AdminRecipeListItem[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ country: "PT" as Country, categoryId: "", mealId: "", title: "", servings: 2 });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setItems(null);
    const qs = new URLSearchParams();
    if (country) qs.set("country", country);
    if (category) qs.set("category", category);
    if (meal) qs.set("meal", meal);
    if (status) qs.set("status", status);
    if (q.trim()) qs.set("q", q.trim());
    api<{ recipes: AdminRecipeListItem[] }>("GET", `/admin/recipes?${qs}`).then((r) => setItems(r.recipes), () => setItems([]));
  }, [country, category, meal, status, q]);

  const mealNames = useMemo(() => new Map(meals.map((m) => [m.id, mealName(m)])), [meals, mealName]);
  const catName = useMemo(() => new Map(categories.map((c) => [c.id, name(c)])), [categories, name]);

  async function create() {
    setError(null);
    try {
      const r = await api<{ id: string }>("POST", "/admin/recipes", { ...draft, categoryId: draft.categoryId || categories[0]?.id });
      location.hash = `#/recipes/edit/${r.id}`;
    } catch (e) {
      setError(errText(e));
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <Field label={t("admin.rb.country")}>
          <Select value={country} onChange={(e) => setCountry(e.target.value)} className="w-44 bg-card">
            <option value="">{t("admin.rb.all")}</option>
            {countries.map((c) => (
              <option key={c} value={c}>
                {t(countryKey(c))}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("admin.rb.category")}>
          <Select value={category} onChange={(e) => setCategory(e.target.value)} className="w-48 bg-card">
            <option value="">{t("admin.rb.all")}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {name(c)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("admin.rb.meal")}>
          <Select value={meal} onChange={(e) => setMeal(e.target.value)} className="w-44 bg-card">
            <option value="">{t("admin.rb.all")}</option>
            {meals.map((m) => (
              <option key={m.id} value={m.id}>
                {mealName(m)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("admin.rb.status")}>
          <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-40 bg-card">
            <option value="">{t("admin.rb.all")}</option>
            <option value="draft">{t("admin.rb.status.draft")}</option>
            <option value="published">{t("admin.rb.status.published")}</option>
          </Select>
        </Field>
        <Input className="max-w-xs bg-card" placeholder={t("admin.search")} value={q} onChange={(e) => setQ(e.target.value)} />
        <Button className="ml-auto" onClick={() => setCreating((v) => !v)}>
          <Plus /> {t("admin.rb.new")}
        </Button>
      </div>

      {creating ? (
        <Card title={t("admin.rb.new")} hint={t("admin.rb.newHint")}>
          <div className="grid gap-3 md:grid-cols-12">
            <Field label={t("admin.rb.country")} className="md:col-span-2">
              <Select value={draft.country} onChange={(e) => setDraft({ ...draft, country: e.target.value as Country })}>
                {countries.map((c) => (
                  <option key={c} value={c}>
                    {t(countryKey(c))}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("admin.rb.category")} className="md:col-span-2">
              <Select value={draft.categoryId || categories[0]?.id || ""} onChange={(e) => setDraft({ ...draft, categoryId: e.target.value })}>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {name(c)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("admin.rb.meal")} className="md:col-span-2">
              <Select value={draft.mealId} onChange={(e) => setDraft({ ...draft, mealId: e.target.value })}>
                <option value="">{t("admin.rb.mealNone")}</option>
                {meals.map((m) => (
                  <option key={m.id} value={m.id}>
                    {mealName(m)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("admin.rb.title")} className="md:col-span-4">
              <Input value={draft.title} maxLength={120} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </Field>
            <Field label={t("admin.rb.servings")} className="md:col-span-2">
              <Input type="number" min={1} max={50} value={draft.servings} onChange={(e) => setDraft({ ...draft, servings: Math.max(1, Number(e.target.value) || 1) })} />
            </Field>
          </div>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <div>
            <Button onClick={create} disabled={!draft.title.trim() || categories.length === 0}>
              {t("admin.rb.create")}
            </Button>
          </div>
        </Card>
      ) : null}

      {items === null ? (
        <Loader2 className="mx-auto mt-10 size-6 animate-spin text-primary" />
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("admin.rb.none")}</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((r) => (
            <a key={r.id} href={`#/recipes/edit/${r.id}`} className="flex gap-3 rounded-3xl bg-card p-4 ring-1 ring-border transition hover:ring-ring">
              <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-muted text-muted-foreground">
                {r.hasImage ? <img src={`${API_URL}/admin/recipes/${r.id}/image?v=${encodeURIComponent(r.updatedAt)}`} alt="" className="size-full object-contain" /> : <ImageOff className="size-5" />}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="truncate font-heading text-base font-bold">{r.title}</h3>
                <p className="truncate text-xs text-muted-foreground">
                  {t(countryKey(r.country))} · {catName.get(r.categoryId) ?? ""}{r.mealId ? ` · ${mealNames.get(r.mealId) ?? ""}` : ""} · {t("admin.rb.portions", { n: r.servings })}
                </p>
                <div className="mt-2 flex items-center gap-3">
                  <span className={`rounded-full px-2 py-0.5 text-xs ${r.status === "published" ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"}`}>{t(`admin.rb.status.${r.status}`)}</span>
                  <DifficultyBars level={r.difficulty} />
                </div>
              </div>
            </a>
          ))}
        </div>
      )}
    </>
  );
}
