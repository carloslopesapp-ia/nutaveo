/** Categorias das receitas, Refeições, Categorias e Material dos exercícios: o mesmo ecrã para criar, editar e apagar. */
import { useState } from "react";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import type { AdminCategory } from "@nutaveo/domain";
import { locales, localeNames, type Locale } from "@nutaveo/i18n";
import { api } from "@/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, Field } from "@/components/form";
import { useT } from "@/i18n";
import { useCategories, useErrorText, useMeals } from "./shared";
import { useExerciseCategories, useExerciseEquipment } from "../exercises/shared";

const empty = () => ({ id: null as string | null, slug: "", names: Object.fromEntries(locales.map((l) => [l, ""])) as Record<Locale, string> });

const TEXTS = {
  category: { path: "/admin/recipe-categories", intro: "admin.rb.catIntro", add: "admin.rb.catNew", edit: "admin.rb.catEdit", count: "admin.rb.catCount", del: "admin.rb.catDeleteConfirm", ph: "vegan" },
  meal: { path: "/admin/recipe-meals", intro: "admin.rb.mealIntro", add: "admin.rb.mealNew", edit: "admin.rb.mealEdit", count: "admin.rb.mealCount", del: "admin.rb.mealDeleteConfirm", ph: "breakfast" },
  equipment: { path: "/admin/exercise-equipment", intro: "admin.ex.equipIntro", add: "admin.ex.equipNew", edit: "admin.ex.equipEdit", count: "admin.ex.catCount", del: "admin.ex.equipDeleteConfirm", ph: "dumbbells" },
  exercise: { path: "/admin/exercise-categories", intro: "admin.ex.catIntro", add: "admin.rb.catNew", edit: "admin.rb.catEdit", count: "admin.ex.catCount", del: "admin.rb.catDeleteConfirm", ph: "yoga" },
} as const;

export function Categories({ kind = "category" }: { kind?: "category" | "meal" | "exercise" | "equipment" }) {
  const t = useT();
  const errText = useErrorText();
  const k = TEXTS[kind];
  const cats = useCategories();
  const mealsHook = useMeals();
  const exHook = useExerciseCategories();
  const eqHook = useExerciseEquipment();
  const { name, reload } = kind === "meal" ? mealsHook : kind === "exercise" ? exHook : kind === "equipment" ? eqHook : cats;
  const categories: AdminCategory[] = kind === "meal" ? mealsHook.meals : kind === "exercise" ? exHook.asCategories : kind === "equipment" ? eqHook.asCategories : cats.categories;
  const [form, setForm] = useState<ReturnType<typeof empty> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!form) return;
    setBusy(true);
    setError(null);
    try {
      const body = { slug: form.slug.trim(), names: form.names };
      if (form.id) await api("PUT", `${k.path}/${form.id}`, body);
      else await api("POST", k.path, body);
      setForm(null);
      reload();
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove(c: AdminCategory) {
    if (!confirm(t(k.del, { name: name(c) }))) return;
    try {
      await api("DELETE", `${k.path}/${c.id}`);
      reload();
    } catch (e) {
      alert(errText(e));
    }
  }

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{t(k.intro)}</p>
        <Button onClick={() => setForm(empty())}>
          <Plus /> {t(k.add)}
        </Button>
      </div>

      {form ? (
        <Card title={form.id ? t(k.edit) : t(k.add)}>
          <div className="grid gap-3 md:grid-cols-3">
            <Field label={t("admin.rb.catSlug")}>
              <Input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase() })} placeholder={k.ph} />
            </Field>
            {locales.map((l) => (
              <Field key={l} label={localeNames[l]}>
                <Input value={form.names[l]} maxLength={80} onChange={(e) => setForm({ ...form, names: { ...form.names, [l]: e.target.value } })} />
              </Field>
            ))}
          </div>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <div className="flex gap-2">
            <Button onClick={save} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : null} {t("admin.rb.save")}
            </Button>
            <Button variant="ghost" onClick={() => setForm(null)}>
              {t("admin.rb.cancel")}
            </Button>
          </div>
        </Card>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {categories.map((c) => (
          <article key={c.id} className="flex items-center justify-between gap-3 rounded-3xl bg-card p-4 ring-1 ring-border">
            <div className="min-w-0">
              <h3 className="truncate font-heading text-base font-bold">{name(c)}</h3>
              <p className="text-xs text-muted-foreground">
                {c.slug} · {t(k.count, { n: c.recipeCount })}
              </p>
            </div>
            <div className="flex shrink-0 gap-1">
              <Button variant="ghost" size="icon-sm" aria-label={t("admin.rb.edit")} onClick={() => setForm({ id: c.id, slug: c.slug, names: c.names })}>
                <Pencil />
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label={t("admin.remove")} onClick={() => remove(c)}>
                <Trash2 />
              </Button>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
