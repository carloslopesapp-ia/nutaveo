/** Supermercados onde a IA pesquisa preços: criar, editar, apagar. O endereço limita a pesquisa a esse site. */
import { useCallback, useEffect, useState } from "react";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import type { AdminSupermarket } from "@nutaveo/domain";
import { api } from "@/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, Field, Select } from "@/components/form";
import { useT } from "@/i18n";
import { countries, countryKey, useErrorText } from "./shared";

type Form = { id: string | null; country: string; name: string; domain: string };
const empty = (): Form => ({ id: null, country: "PT", name: "", domain: "" });

export function SupermarketsManager() {
  const t = useT();
  const errText = useErrorText();
  const [items, setItems] = useState<AdminSupermarket[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    api<{ supermarkets: AdminSupermarket[] }>("GET", "/admin/supermarkets").then((r) => setItems(r.supermarkets), () => setItems([]));
  }, []);
  useEffect(reload, [reload]);

  async function save() {
    if (!form) return;
    setBusy(true);
    setError(null);
    try {
      const body = { country: form.country, name: form.name.trim(), domain: form.domain.trim() };
      if (form.id) await api("PUT", `/admin/supermarkets/${form.id}`, body);
      else await api("POST", "/admin/supermarkets", body);
      setForm(null);
      reload();
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove(x: AdminSupermarket) {
    if (!confirm(t("admin.rb.storeDeleteConfirm", { name: x.name }))) return;
    try {
      await api("DELETE", `/admin/supermarkets/${x.id}`);
      reload();
    } catch (e) {
      alert(errText(e));
    }
  }

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{t("admin.rb.storeIntro")}</p>
        <Button onClick={() => (setError(null), setForm(empty()))}>
          <Plus /> {t("admin.rb.storeNew")}
        </Button>
      </div>

      {form ? (
        <Card title={form.id ? t("admin.rb.storeEdit") : t("admin.rb.storeNew")}>
          <div className="grid gap-3 md:grid-cols-3">
            <Field label={t("admin.rb.storeCountry")}>
              <Select value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })}>
                {countries.map((c) => (
                  <option key={c} value={c}>
                    {t(countryKey(c))}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("admin.rb.storeName")}>
              <Input value={form.name} maxLength={80} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Continente" />
            </Field>
            <Field label={t("admin.rb.storeDomain")}>
              <Input value={form.domain} maxLength={120} onChange={(e) => setForm({ ...form, domain: e.target.value })} placeholder="continente.pt" />
              <span className="text-xs text-muted-foreground">{t("admin.rb.storeDomainHint")}</span>
            </Field>
          </div>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <div className="flex gap-2">
            <Button onClick={save} disabled={busy || !form.name.trim() || !form.domain.trim()}>
              {busy ? <Loader2 className="animate-spin" /> : null} {t("admin.rb.save")}
            </Button>
            <Button variant="ghost" onClick={() => setForm(null)}>
              {t("admin.rb.cancel")}
            </Button>
          </div>
        </Card>
      ) : null}

      {countries.map((c) => {
        const list = items.filter((x) => x.country === c);
        return (
          <section key={c} className="flex flex-col gap-2">
            <h3 className="font-heading text-sm font-bold text-muted-foreground">{t(countryKey(c))}</h3>
            {list.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("admin.rb.storeEmpty")}</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {list.map((x) => (
                  <article key={x.id} className="flex items-center justify-between gap-3 rounded-3xl bg-card p-4 ring-1 ring-border">
                    <div className="min-w-0">
                      <h4 className="truncate font-heading text-base font-bold">{x.name}</h4>
                      <p className="truncate text-xs text-muted-foreground">{x.domain}</p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button variant="ghost" size="icon-sm" aria-label={t("admin.rb.edit")} onClick={() => (setError(null), setForm({ id: x.id, country: x.country, name: x.name, domain: x.domain }))}>
                        <Pencil />
                      </Button>
                      <Button variant="ghost" size="icon-sm" aria-label={t("admin.remove")} onClick={() => remove(x)}>
                        <Trash2 />
                      </Button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        );
      })}
    </>
  );
}
