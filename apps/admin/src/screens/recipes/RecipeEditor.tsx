/** Editor de uma receita: país → categoria → título → porções → ingredientes → nutrientes → passos → foto → custo → etiquetas. */
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, FileDown, Loader2, Trash2 } from "lucide-react";
import { RECIPE_LIMITS_ADMIN, type AdminRecipe, type Country } from "@nutaveo/domain";
import { api } from "@/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, Field, Select, Textarea } from "@/components/form";
import { useLocale, useT } from "@/i18n";
import { printRecipeSheet } from "@/lib/recipePdf";
import { countries, countryKey, useCategories, useErrorText, useMeals } from "./shared";
import { DifficultyBars } from "./DifficultyBars";
import { Highlights } from "./Highlights";
import { Ingredients } from "./Ingredients";
import { Seasonings } from "./Seasonings";
import { Nutrition } from "./Nutrition";
import { Steps } from "./Steps";
import { Photo } from "./Photo";
import { CostCard } from "./CostCard";
import { Tags } from "./Tags";

export type EditorApi = { recipe: AdminRecipe; reload: () => Promise<void>; run: (fn: () => Promise<unknown>) => Promise<boolean>; error: string | null };

type BasicsForm = { country: Country; categoryId: string; mealId: string; title: string; description: string; servings: number; difficulty: number; prepMin: number; cookMin: number };
const formFrom = (r: AdminRecipe): BasicsForm => ({ country: r.country, categoryId: r.categoryId, mealId: r.mealId, title: r.title, description: r.description, servings: r.servings, difficulty: r.difficulty, prepMin: r.prepMin, cookMin: r.cookMin });
const formDiffers = (f: BasicsForm, r: AdminRecipe) => {
  const b = formFrom(r);
  return (Object.keys(b) as (keyof BasicsForm)[]).some((k) => f[k] !== b[k]);
};

export function RecipeEditor({ id }: { id: string }) {
  const t = useT();
  const { locale } = useLocale();
  const errText = useErrorText();
  const { categories, name } = useCategories();
  const { meals, name: mealName } = useMeals();
  const [recipe, setRecipe] = useState<AdminRecipe | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ country: "PT" as Country, categoryId: "", mealId: "", title: "", description: "", servings: 2, difficulty: 1, prepMin: 0, cookMin: 0 });
  const [saved, setSaved] = useState(false);

  const recipeRef = useRef<AdminRecipe | null>(null);

  const reload = useCallback(async () => {
    try {
      const r = await api<AdminRecipe>("GET", `/admin/recipes/${id}`);
      const prev = recipeRef.current;
      recipeRef.current = r;
      setRecipe(r);
      // Não apaga o que a pessoa escreveu e ainda não ficou guardado (ex.: tempos) quando outra ação recarrega a receita.
      setForm((f) => (prev && formDiffers(f, prev) ? f : formFrom(r)));
    } catch {
      setMissing(true);
    }
  }, [id]);
  useEffect(() => {
    recipeRef.current = null;
    setRecipe(null);
    reload();
  }, [reload]);

  // Guarda sozinho 1 segundo depois de parares de escrever (tempos, dificuldade, porções, título...).
  useEffect(() => {
    const cur = recipeRef.current;
    if (!cur || !form.title.trim() || !formDiffers(form, cur)) return;
    const snapshot = form;
    const timer = setTimeout(async () => {
      try {
        await api("PUT", `/admin/recipes/${id}`, snapshot);
        const r = await api<AdminRecipe>("GET", `/admin/recipes/${id}`);
        recipeRef.current = r;
        setRecipe(r);
        setError(null);
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
      } catch (e) {
        setError(errText(e));
      }
    }, 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, id]);

  /** Corre uma ação, mostra o erro em palavras e volta a ler a receita. */
  const run = useCallback(
    async (fn: () => Promise<unknown>) => {
      setError(null);
      try {
        await fn();
        await reload();
        return true;
      } catch (e) {
        setError(errText(e));
        return false;
      }
    },
    [reload, errText],
  );

  if (missing) return <p className="text-sm text-destructive">{t("admin.rb.notFound")}</p>;
  if (!recipe) return <Loader2 className="mx-auto mt-10 size-6 animate-spin text-primary" />;

  const dirty = formDiffers(form, recipe);
  const countryLocked = recipe.ingredients.length > 0;
  const ctx: EditorApi = { recipe, reload, run, error };
  const num = (v: string, max: number) => Math.min(max, Math.max(0, Math.floor(Number(v) || 0)));

  async function save() {
    if (await run(() => api("PUT", `/admin/recipes/${id}`, form))) {
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    }
  }
  async function togglePublish() {
    await run(() => api("PUT", `/admin/recipes/${id}`, { status: recipe!.status === "published" ? "draft" : "published", ...form }));
  }
  async function remove() {
    if (!confirm(t("admin.rb.deleteConfirm", { title: recipe!.title }))) return;
    await api("DELETE", `/admin/recipes/${id}`);
    location.hash = "#/recipes/list";
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="sm" asChild>
          <a href="#/recipes/list">
            <ArrowLeft /> {t("admin.rb.back")}
          </a>
        </Button>
        <span className={`rounded-full px-2 py-0.5 text-xs ${recipe.status === "published" ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"}`}>{t(`admin.rb.status.${recipe.status}`)}</span>
        <div className="ml-auto flex gap-2">
          <Button variant="outline" disabled={recipe.ingredients.length === 0} onClick={() => printRecipeSheet({ ...recipe, ...form, difficulty: form.difficulty as AdminRecipe["difficulty"] }, t, locale)} title={t("admin.rb.pdfHint")}>
            <FileDown /> {t("admin.rb.pdf")}
          </Button>
          <Button variant="outline" onClick={togglePublish}>
            {recipe.status === "published" ? t("admin.rb.unpublish") : t("admin.rb.publish")}
          </Button>
          <Button variant="ghost" size="icon" aria-label={t("admin.remove")} onClick={remove}>
            <Trash2 />
          </Button>
        </div>
      </div>
      {error ? (
        <p role="alert" className="rounded-2xl bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <Card title={t("admin.rb.basics")} hint={t("admin.rb.basicsHint")}>
        <div className="grid gap-3 md:grid-cols-12">
          <Field label={t("admin.rb.country")} className="md:col-span-2">
            <Select value={form.country} disabled={countryLocked} onChange={(e) => setForm({ ...form, country: e.target.value as Country })}>
              {countries.map((c) => (
                <option key={c} value={c}>
                  {t(countryKey(c))}
                </option>
              ))}
            </Select>
            {countryLocked ? <span className="text-xs text-muted-foreground">{t("admin.rb.countryLocked")}</span> : null}
          </Field>
          <Field label={t("admin.rb.category")} className="md:col-span-2">
            <Select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {name(c)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("admin.rb.meal")} className="md:col-span-2">
            <Select value={form.mealId} onChange={(e) => setForm({ ...form, mealId: e.target.value })}>
              <option value="">{t("admin.rb.mealNone")}</option>
              {meals.map((m) => (
                <option key={m.id} value={m.id}>
                  {mealName(m)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("admin.rb.title")} className="md:col-span-6">
            <Input value={form.title} maxLength={RECIPE_LIMITS_ADMIN.titleMax} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </Field>
          <Field label={t("admin.rb.description")} className="md:col-span-12">
            <Textarea value={form.description} maxLength={RECIPE_LIMITS_ADMIN.descriptionMax} placeholder={t("admin.rb.descriptionPh")} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            <span className="text-xs text-muted-foreground">{form.description.length}/{RECIPE_LIMITS_ADMIN.descriptionMax}</span>
          </Field>
          <Field label={t("admin.rb.servings")} className="md:col-span-3">
            <Input type="number" min={1} max={RECIPE_LIMITS_ADMIN.servingsMax} value={form.servings} onChange={(e) => setForm({ ...form, servings: Math.max(1, num(e.target.value, RECIPE_LIMITS_ADMIN.servingsMax)) })} />
          </Field>
          <Field label={t("admin.rb.prep")} className="md:col-span-3">
            <Input type="number" min={0} value={form.prepMin} onChange={(e) => setForm({ ...form, prepMin: num(e.target.value, RECIPE_LIMITS_ADMIN.minutesMax) })} />
          </Field>
          <Field label={t("admin.rb.cook")} className="md:col-span-3">
            <Input type="number" min={0} value={form.cookMin} onChange={(e) => setForm({ ...form, cookMin: num(e.target.value, RECIPE_LIMITS_ADMIN.minutesMax) })} />
          </Field>
          <div className="flex flex-col gap-1 text-sm md:col-span-3">
            <span className="text-xs font-medium text-muted-foreground">{t("admin.rb.difficultyLabel")}</span>
            <DifficultyBars level={form.difficulty} onPick={(n) => setForm({ ...form, difficulty: n })} />
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Button onClick={save} disabled={!dirty || !form.title.trim()}>
            {t("admin.rb.save")}
          </Button>
          {saved ? <span className="text-sm text-primary">{t("admin.rb.saved")}</span> : null}
        </div>
      </Card>

      <Highlights recipe={recipe} />
      <Ingredients ctx={ctx} servings={form.servings} />
      <Seasonings ctx={ctx} />
      <Nutrition recipe={recipe} />
      <Steps ctx={ctx} />
      <Steps ctx={ctx} kind="benefit" />
      <Steps ctx={ctx} kind="substitution" />
      <Photo ctx={ctx} />
      <CostCard ctx={ctx} />
      <Tags ctx={ctx} />
    </>
  );
}
