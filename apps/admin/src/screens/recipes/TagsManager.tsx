/** Etiquetas das receitas: criar, editar, apagar (as de origem só mudam de nome e palavras). */
import { useCallback, useEffect, useState } from "react";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import type { AdminTag } from "@nutaveo/domain";
import { locales, localeNames, type Locale } from "@nutaveo/i18n";
import { api } from "@/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, Field, Textarea } from "@/components/form";
import { useLocale, useT } from "@/i18n";
import { useErrorText } from "./shared";

const empty = () => ({ key: "", isNew: true, names: Object.fromEntries(locales.map((l) => [l, ""])) as Record<Locale, string>, words: "" });

export function TagsManager() {
  const t = useT();
  const { locale } = useLocale();
  const errText = useErrorText();
  const [tags, setTags] = useState<AdminTag[]>([]);
  const [form, setForm] = useState<ReturnType<typeof empty> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = (x: AdminTag) => x.names[locale as Locale] || x.names["pt-PT"] || x.key;

  const reload = useCallback(() => {
    api<{ tags: AdminTag[] }>("GET", "/admin/recipe-tags").then((r) => setTags(r.tags), () => setTags([]));
  }, []);
  useEffect(reload, [reload]);

  async function save() {
    if (!form) return;
    setBusy(true);
    setError(null);
    try {
      const body = { names: form.names, words: form.words };
      if (form.isNew) await api("POST", "/admin/recipe-tags", { key: form.key.trim(), ...body });
      else await api("PUT", `/admin/recipe-tags/${form.key}`, body);
      setForm(null);
      reload();
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove(x: AdminTag) {
    if (!confirm(t("admin.rb.tagDeleteConfirm", { name: name(x) }))) return;
    try {
      await api("DELETE", `/admin/recipe-tags/${x.key}`);
      reload();
    } catch (e) {
      alert(errText(e));
    }
  }

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{t("admin.rb.tagIntro")}</p>
        <Button onClick={() => setForm(empty())}>
          <Plus /> {t("admin.rb.tagNew")}
        </Button>
      </div>

      {form ? (
        <Card title={form.isNew ? t("admin.rb.tagNew") : t("admin.rb.tagEdit")}>
          <div className="grid gap-3 md:grid-cols-3">
            <Field label={t("admin.rb.tagKey")}>
              <Input value={form.key} disabled={!form.isNew} onChange={(e) => setForm({ ...form, key: e.target.value.toLowerCase() })} placeholder="pork" />
            </Field>
            {locales.map((l) => (
              <Field key={l} label={localeNames[l]}>
                <Input value={form.names[l]} maxLength={80} onChange={(e) => setForm({ ...form, names: { ...form.names, [l]: e.target.value } })} />
              </Field>
            ))}
          </div>
          <Field label={t("admin.rb.tagWords")}>
            <Textarea value={form.words} maxLength={600} onChange={(e) => setForm({ ...form, words: e.target.value })} />
            <span className="text-xs text-muted-foreground">{t("admin.rb.tagWordsHint")}</span>
          </Field>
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
        {tags.map((x) => (
          <article key={x.key} className="flex items-center justify-between gap-3 rounded-3xl bg-card p-4 ring-1 ring-border">
            <div className="min-w-0">
              <h3 className="truncate font-heading text-base font-bold">{name(x)}</h3>
              <p className="text-xs text-muted-foreground">
                {x.key} · {t("admin.rb.tagCount", { n: x.recipeCount })}
                {x.builtin ? ` · ${t("admin.rb.tagBuiltin")}` : ""}
              </p>
            </div>
            <div className="flex shrink-0 gap-1">
              <Button variant="ghost" size="icon-sm" aria-label={t("admin.rb.edit")} onClick={() => setForm({ key: x.key, isNew: false, names: x.names, words: x.words })}>
                <Pencil />
              </Button>
              {x.builtin ? null : (
                <Button variant="ghost" size="icon-sm" aria-label={t("admin.remove")} onClick={() => remove(x)}>
                  <Trash2 />
                </Button>
              )}
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
