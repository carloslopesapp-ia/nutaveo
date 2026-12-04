/** Categorias de receitas: criar, editar, apagar (tradicional, vegana, vegetariana...). */
import { useState } from "react";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import type { AdminCategory } from "@nutaveo/domain";
import { locales, localeNames, type Locale } from "@nutaveo/i18n";
import { api } from "@/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, Field } from "@/components/form";
import { useT } from "@/i18n";
import { useCategories, useErrorText } from "./shared";

const empty = () => ({ id: null as string | null, slug: "", names: Object.fromEntries(locales.map((l) => [l, ""])) as Record<Locale, string> });

export function Categories() {
  const t = useT();
  const errText = useErrorText();
  const { categories, name, reload } = useCategories();
  const [form, setForm] = useState<ReturnType<typeof empty> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!form) return;
    setBusy(true);
    setError(null);
    try {
      const body = { slug: form.slug.trim(), names: form.names };
      if (form.id) await api("PUT", `/admin/recipe-categories/${form.id}`, body);
      else await api("POST", "/admin/recipe-categories", body);
      setForm(null);
      reload();
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove(c: AdminCategory) {
    if (!confirm(t("admin.rb.catDeleteConfirm", { name: name(c) }))) return;
    try {
      await api("DELETE", `/admin/recipe-categories/${c.id}`);
      reload();
    } catch (e) {
      alert(errText(e));
    }
  }

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{t("admin.rb.catIntro")}</p>
        <Button onClick={() => setForm(empty())}>
          <Plus /> {t("admin.rb.catNew")}
        </Button>
      </div>

      {form ? (
        <Card title={form.id ? t("admin.rb.catEdit") : t("admin.rb.catNew")}>
          <div className="grid gap-3 md:grid-cols-3">
            <Field label={t("admin.rb.catSlug")}>
              <Input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase() })} placeholder="vegan" />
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
                {c.slug} · {t("admin.rb.catCount", { n: c.recipeCount })}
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
