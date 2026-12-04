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

type Range = { minMinor: number; maxMinor: number };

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
  const [lineBusy, setLineBusy] = useState<number | null>(null);
  const [lineErr, setLineErr] = useState<{ i: number; text: string } | null>(null);
  const [delta, setDelta] = useState<{ before: Range; after: Range } | null>(null);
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

  /** Muda o supermercado de UM ingrediente: a IA procura só esse item na loja e o total passa a ser a soma das linhas. */
  async function reprice(i: number, storeId: string) {
    setLineBusy(i);
    setLineErr(null);
    setDelta(null);
    try {
      const r = await api<{ before: Range; after: Range }>("POST", `/admin/recipes/${recipe.id}/cost/sources/${i}/reprice`, { supermarketId: storeId });
      setDelta(r);
      await ctx.reload();
    } catch (e) {
      const store = stores.find((x) => x.id === storeId)?.name ?? "";
      if (e instanceof ApiError && e.code === "price_not_found") setLineErr({ i, text: t("admin.rb.costLineNotFound", { store }) });
      else if (e instanceof ApiError && e.code === "recalc_needed") setLineErr({ i, text: t("admin.rb.costLegacy") });
      else setLineErr({ i, text: errText(e) });
    } finally {
      setLineBusy(null);
    }
  }

  const range = (min: number, max: number, cur: string) => (min === max ? money(min, cur, locale) : `${money(min, cur, locale)} – ${money(max, cur, locale)}`);
  const legacy = !!cost && cost.sources.some((x) => x.minMinor == null);
  const mid = (r: Range) => (r.minMinor + r.maxMinor) / 2;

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
          {legacy ? <p className="rounded-2xl bg-muted p-3 text-xs text-muted-foreground">{t("admin.rb.costLegacy")}</p> : null}
          {delta ? (
            <p role="status" className="rounded-2xl bg-primary/10 p-3 text-sm">
              {t("admin.rb.costDelta", { from: range(delta.before.minMinor, delta.before.maxMinor, cost.currency), to: range(delta.after.minMinor, delta.after.maxMinor, cost.currency) })}{" "}
              <strong>
                {mid(delta.before) > mid(delta.after)
                  ? t("admin.rb.costSaved", { n: money(Math.round(mid(delta.before) - mid(delta.after)), cost.currency, locale) })
                  : mid(delta.before) < mid(delta.after)
                    ? t("admin.rb.costDearer", { n: money(Math.round(mid(delta.after) - mid(delta.before)), cost.currency, locale) })
                    : t("admin.rb.costSame")}
              </strong>
            </p>
          ) : null}
          <ul className="divide-y divide-border rounded-2xl ring-1 ring-border">
            {cost.sources.map((s, i) => (
              <li key={`${i}:${s.url}`} className="flex flex-col gap-2 px-3 py-2 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span>
                    {s.item}
                    {s.grams ? <span className="text-muted-foreground"> · {s.grams} g</span> : null}
                    <span className="text-muted-foreground"> · {s.minMinor != null && s.maxMinor != null ? range(s.minMinor, s.maxMinor, cost.currency) : s.price}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    <a href={s.url} target="_blank" rel="noreferrer noopener" className="flex items-center gap-1 text-xs text-primary hover:underline">
                      {s.store} <ExternalLink className="size-3" />
                    </a>
                    {s.minMinor != null && stores.length > 0 ? (
                      <span className="flex items-center gap-1">
                        {lineBusy === i ? <Loader2 className="size-4 animate-spin text-primary" /> : null}
                        <Select
                          value=""
                          disabled={lineBusy !== null || busy}
                          aria-label={t("admin.rb.costLineChange")}
                          title={t("admin.rb.costLineHint")}
                          className="h-8 w-auto text-xs"
                          onChange={(e) => e.target.value && reprice(i, e.target.value)}
                        >
                          <option value="">{t("admin.rb.costLineChange")}</option>
                          {stores
                            .filter((x) => x.name !== s.store)
                            .map((x) => (
                              <option key={x.id} value={x.id}>
                                {x.name}
                              </option>
                            ))}
                        </Select>
                      </span>
                    ) : null}
                    <Button variant="ghost" size="icon-sm" aria-label={t("admin.rb.costFixLink")} title={t("admin.rb.costFixLink")} onClick={() => (setEditing(i), setLink(s.url))}>
                      <Pencil />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label={t("admin.rb.costRemoveSource")} title={t("admin.rb.costRemoveSource")} onClick={() => run(() => api("DELETE", `/admin/recipes/${recipe.id}/cost/sources/${i}`))}>
                      <Trash2 />
                    </Button>
                  </span>
                </div>
                {lineErr?.i === i ? (
                  <p role="alert" className="text-xs text-destructive">
                    {lineErr.text}
                  </p>
                ) : null}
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
