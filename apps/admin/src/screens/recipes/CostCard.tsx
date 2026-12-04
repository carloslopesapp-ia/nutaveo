/** Custo aproximado: a IA pesquisa preços de supermercado no país da receita e mostra as fontes e a data. */
import { useEffect, useState } from "react";
import { ExternalLink, Loader2, Pencil, Search, Trash2, X } from "lucide-react";
import type { AdminSupermarket } from "@nutaveo/domain";
import { ApiError, api } from "@/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, Select } from "@/components/form";
import { useLocale, useT } from "@/i18n";
import { countryKey, money, useErrorText } from "./shared";
import type { EditorApi } from "./RecipeEditor";

export function CostCard({ ctx }: { ctx: EditorApi }) {
  const t = useT();
  const { locale } = useLocale();
  const errText = useErrorText();
  const { recipe, run } = ctx;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [link, setLink] = useState("");
  const [stores, setStores] = useState<AdminSupermarket[]>([]);
  const [storeId, setStoreId] = useState("");
  const [missing, setMissing] = useState<string | null>(null);
  const cost = recipe.cost;

  useEffect(() => {
    api<{ supermarkets: AdminSupermarket[] }>("GET", `/admin/supermarkets?country=${recipe.country}`).then((r) => setStores(r.supermarkets), () => setStores([]));
  }, [recipe.country]);

  async function estimate(id = storeId) {
    setBusy(true);
    setErr(null);
    setMissing(null);
    try {
      await api("POST", `/admin/recipes/${recipe.id}/cost`, id ? { supermarketId: id } : {});
      await ctx.reload();
    } catch (e) {
      if (e instanceof ApiError && e.code === "price_not_found") setMissing(stores.find((s) => s.id === id)?.name ?? "");
      else setErr(errText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      title={t("admin.rb.cost")}
      hint={t("admin.rb.costHint", { country: t(countryKey(recipe.country)) })}
      actions={
        <div className="flex items-center gap-2">
          <Select value={storeId} onChange={(e) => setStoreId(e.target.value)} aria-label={t("admin.rb.costStore")} className="w-auto">
            <option value="">{t("admin.rb.costStoreAny")}</option>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
          <Button size="sm" onClick={() => estimate()} disabled={busy || recipe.ingredients.length === 0}>
            {busy ? <Loader2 className="animate-spin" /> : <Search />} {cost ? t("admin.rb.costRedo") : t("admin.rb.costRun")}
          </Button>
        </div>
      }
    >
      {missing !== null ? (
        <div role="alert" className="flex flex-col gap-2 rounded-2xl bg-muted p-3 text-sm">
          <p>{t("admin.rb.costNotFound", { store: missing })}</p>
          <p className="font-medium">{t("admin.rb.costAsk")}</p>
          <div className="flex flex-wrap gap-2">
            {stores
              .filter((s) => s.name !== missing)
              .map((s) => (
                <Button key={s.id} size="sm" variant="outline" disabled={busy} onClick={() => (setStoreId(s.id), estimate(s.id))}>
                  {t("admin.rb.costTryOther")}: {s.name}
                </Button>
              ))}
          </div>
        </div>
      ) : null}
      {err ? (
        <p role="alert" className="text-sm text-destructive">
          {err}
        </p>
      ) : null}
      {cost ? (
        <div className="flex flex-col gap-3">
          <p className="font-heading text-2xl font-bold">
            {money(cost.minMinor, cost.currency, locale)} – {money(cost.maxMinor, cost.currency, locale)}
            <span className="ml-2 text-sm font-normal text-muted-foreground">{t("admin.rb.costPer", { price: money(Math.round(cost.maxMinor / Math.max(1, recipe.servings)), cost.currency, locale) })}</span>
          </p>
          {cost.supermarket ? <p className="text-sm font-medium">{t("admin.rb.costFrom", { store: cost.supermarket })}</p> : null}
          <p className="text-xs text-muted-foreground">{t("admin.rb.costChecked", { date: new Date(cost.checkedAt).toLocaleDateString(locale), currency: cost.currency })}</p>
          <ul className="divide-y divide-border rounded-2xl ring-1 ring-border">
            {cost.sources.map((s, i) => (
              <li key={`${i}:${s.url}`} className="flex flex-col gap-2 px-3 py-2 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span>
                    {s.item} <span className="text-muted-foreground">· {s.price}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    <a href={s.url} target="_blank" rel="noreferrer noopener" className="flex items-center gap-1 text-xs text-primary hover:underline">
                      {s.store} <ExternalLink className="size-3" />
                    </a>
                    <Button variant="ghost" size="icon-sm" aria-label={t("admin.rb.costFixLink")} title={t("admin.rb.costFixLink")} onClick={() => (setEditing(i), setLink(s.url))}>
                      <Pencil />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label={t("admin.rb.costRemoveSource")} title={t("admin.rb.costRemoveSource")} onClick={() => run(() => api("DELETE", `/admin/recipes/${recipe.id}/cost/sources/${i}`))}>
                      <Trash2 />
                    </Button>
                  </span>
                </div>
                {editing === i ? (
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2">
                      <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" aria-label={t("admin.rb.costFixLink")} />
                      <Button
                        size="sm"
                        disabled={!/^https:\/\/\S+$/.test(link.trim())}
                        onClick={async () => {
                          if (await run(() => api("PUT", `/admin/recipes/${recipe.id}/cost/sources/${i}`, { url: link.trim() }))) setEditing(null);
                        }}
                      >
                        {t("admin.rb.save")}
                      </Button>
                      <Button variant="ghost" size="icon-sm" aria-label={t("admin.rb.cancel")} onClick={() => setEditing(null)}>
                        <X />
                      </Button>
                    </div>
                    <span className="text-xs text-muted-foreground">{t("admin.rb.costFixLinkHint")}</span>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
          {cost.note ? <p className="text-xs text-muted-foreground">{cost.note}</p> : null}
          <div>
            <Button variant="ghost" size="sm" onClick={() => run(() => api("DELETE", `/admin/recipes/${recipe.id}/cost`))}>
              <Trash2 /> {t("admin.remove")}
            </Button>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t("admin.rb.costNone")}</p>
      )}
    </Card>
  );
}
