/** Lista de exercícios com filtros (categoria, nível, idade, material, estado) e pesquisa + criar um novo. */
import { useEffect, useMemo, useState } from "react";
import { Film, ImageOff, Languages, Loader2, Plus } from "lucide-react";
import { ageGroups, exerciseLevels, type AdminExerciseListItem } from "@nutaveo/domain";
import { localeNames, type Locale } from "@nutaveo/i18n";
import { API_URL, api } from "@/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, Field, Select } from "@/components/form";
import { useLocale, useT } from "@/i18n";
import { useErrorText } from "../recipes/shared";
import { ageKey, levelKey, useExerciseCategories, useExerciseEquipment } from "./shared";

export function ExerciseList() {
  const t = useT();
  const { locale } = useLocale();
  const errText = useErrorText();
  const { categories, name } = useExerciseCategories();
  const equip = useExerciseEquipment();
  const [filters, setFilters] = useState({ category: "", level: "", age: "", equipment: "", status: "", q: "" });
  const [items, setItems] = useState<AdminExerciseListItem[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ slug: "", categoryId: "", title: "" });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setItems(null);
    const qs = new URLSearchParams({ locale });
    for (const [k, v] of Object.entries(filters)) if (v.trim()) qs.set(k, v.trim());
    api<{ exercises: AdminExerciseListItem[] }>("GET", `/admin/exercises?${qs}`).then((r) => setItems(r.exercises), () => setItems([]));
  }, [filters, locale]);

  const catName = useMemo(() => new Map(categories.map((c) => [c.id, name(c)])), [categories, name]);
  const set = (k: keyof typeof filters) => (e: { target: { value: string } }) => setFilters((f) => ({ ...f, [k]: e.target.value }));

  async function create() {
    setError(null);
    try {
      const r = await api<{ id: string }>("POST", "/admin/exercises", { ...draft, categoryId: draft.categoryId || categories[0]?.id });
      location.hash = `#/exercises/edit/${r.id}`;
    } catch (e) {
      setError(errText(e));
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <Field label={t("admin.rb.category")}>
          <Select value={filters.category} onChange={set("category")} className="w-48 bg-card">
            <option value="">{t("admin.rb.all")}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {name(c)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("admin.ex.level")}>
          <Select value={filters.level} onChange={set("level")} className="w-32 bg-card">
            <option value="">{t("admin.rb.all")}</option>
            {exerciseLevels.map((l) => (
              <option key={l} value={l}>
                {t(levelKey(l))}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("admin.ex.age")}>
          <Select value={filters.age} onChange={set("age")} className="w-40 bg-card">
            <option value="">{t("admin.rb.all")}</option>
            {ageGroups.map((a) => (
              <option key={a} value={a}>
                {t(ageKey(a))}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("admin.ex.equipment")}>
          <Select value={filters.equipment} onChange={set("equipment")} className="w-44 bg-card">
            <option value="">{t("admin.rb.all")}</option>
            {equip.equipment.map((q) => (
              <option key={q.id} value={q.slug}>
                {equip.name(q)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("admin.rb.status")}>
          <Select value={filters.status} onChange={set("status")} className="w-36 bg-card">
            <option value="">{t("admin.rb.all")}</option>
            <option value="draft">{t("admin.rb.status.draft")}</option>
            <option value="published">{t("admin.ex.status.published")}</option>
          </Select>
        </Field>
        <Input className="max-w-xs bg-card" placeholder={t("admin.search")} value={filters.q} onChange={set("q")} />
        <Button className="ml-auto" onClick={() => setCreating((v) => !v)}>
          <Plus /> {t("admin.ex.new")}
        </Button>
      </div>

      {creating ? (
        <Card title={t("admin.ex.new")} hint={t("admin.ex.newHint")}>
          <div className="grid gap-3 md:grid-cols-12">
            <Field label={t("admin.ex.slug")} className="md:col-span-3">
              <Input value={draft.slug} placeholder="wall-sit" maxLength={60} onChange={(e) => setDraft({ ...draft, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") })} />
            </Field>
            <Field label={t("admin.rb.category")} className="md:col-span-3">
              <Select value={draft.categoryId || categories[0]?.id || ""} onChange={(e) => setDraft({ ...draft, categoryId: e.target.value })}>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {name(c)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("admin.ex.titlePt")} className="md:col-span-6">
              <Input value={draft.title} maxLength={80} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </Field>
          </div>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <div>
            <Button onClick={create} disabled={!draft.title.trim() || draft.slug.length < 2 || categories.length === 0}>
              {t("admin.rb.create")}
            </Button>
          </div>
        </Card>
      ) : null}

      {items === null ? (
        <Loader2 className="mx-auto mt-10 size-6 animate-spin text-primary" />
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("admin.ex.none")}</p>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">{t("admin.ex.count", { n: items.length })}</p>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((x) => (
              <a key={x.id} href={`#/exercises/edit/${x.id}`} className="flex gap-3 rounded-3xl bg-card p-4 ring-1 ring-border transition hover:ring-ring">
                <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-muted text-muted-foreground">
                  {x.hasImage ? <img src={`${API_URL}/exercises/${x.slug}/image?v=${encodeURIComponent(x.updatedAt)}`} alt="" className="size-full object-cover" loading="lazy" /> : <ImageOff className="size-5" />}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate font-heading text-base font-bold">{x.title}</h3>
                  <p className="truncate text-xs text-muted-foreground">
                    {catName.get(x.categoryId) ?? ""} · {t(levelKey(x.level))} · {x.equipment.map(equip.label).join(", ")}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-xs ${x.status === "published" ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"}`}>
                      {x.status === "published" ? t("admin.ex.status.published") : t("admin.rb.status.draft")}
                    </span>
                    {x.hasVideo ? <Film className="size-4 text-primary" aria-label={t("admin.slot.video")} /> : null}
                    {x.missingLocales.length ? (
                      <span className="flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-xs text-destructive" title={x.missingLocales.map((l) => localeNames[l as Locale]).join(", ")}>
                        <Languages className="size-3" /> {t("admin.ex.missingN", { n: x.missingLocales.length })}
                      </span>
                    ) : null}
                  </div>
                </div>
              </a>
            ))}
          </div>
        </>
      )}
    </>
  );
}
