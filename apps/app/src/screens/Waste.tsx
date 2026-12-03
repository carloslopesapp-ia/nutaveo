/**
 * Módulo 7: desperdício alimentar.
 *
 * Analogia: duas gavetas. Na primeira, o caderno de truques "aproveitar em vez de deitar fora" (cada artigo mostra
 * o que ia para o lixo, o resultado, como fazer, o tempo, a conservação e os nutrientes pelas tabelas oficiais).
 * Na segunda, a pessoa mostra o frigorífico e a despensa por foto, confirma a lista e pede 1, 2 ou 3 receitas.
 *
 * As fotos não ficam guardadas (só a lista de alimentos). O perfil nunca vai para a IA: os avisos vêm da API.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, Camera, ChefHat, ChevronRight, CircleCheck, Clock, Flame, Image as ImageIcon, Info, Leaf, Plus, Recycle, ShoppingCart, Sprout, Timer,
  Trash2, TriangleAlert, Users, Wheat, X, Apple, Salad, Archive, ShieldCheck,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { formatNumber, type MessageKey } from "@nutaveo/i18n";
import { formatTemps } from "@nutaveo/i18n/recipes";
import { loadWaste, type WasteContent } from "@nutaveo/i18n/waste";
import {
  WASTE_LIMITS,
  ingredientDef,
  isAllergen,
  wasteCategories,
  type Advice,
  type BillingState,
  type IngredientKey,
  type Nutrients,
  type PantryArea,
  type PantryItem,
  type WasteArticleSummary,
  type WasteArticleView,
  type WasteCategory,
  type WasteRecipe,
  type WasteScanSummary,
  type WasteScanView,
} from "@nutaveo/domain";
import { API_URL, ApiError, api, apiUpload } from "../api";
import { useLocale, useT } from "../i18n";
import { RelatedHazards } from "../hazards/RelatedHazards";
import { shrink } from "../photo";
import { useAmount, useRecipesContent } from "./Recipes";

const catIcon: Record<WasteCategory, LucideIcon> = { peels: Apple, leaves: Leaf, seeds: Sprout, bread: Wheat, ripe: Timer, leftovers: Salad };
const keepIcon = { fridge: Archive, airtight: Archive, freezer: Archive } as const;
const levelIcon = { attention: TriangleAlert, info: Info, good: CircleCheck } as const;
const cat = (c: WasteCategory) => `waste.cat.${c}` as MessageKey;

const mainNutrients: { key: keyof Nutrients; unit: string; sub?: boolean }[] = [
  { key: "energyKcal", unit: "kcal" }, { key: "proteinG", unit: "g" }, { key: "carbsG", unit: "g" }, { key: "sugarsG", unit: "g", sub: true },
  { key: "fatG", unit: "g" }, { key: "saturatedFatG", unit: "g", sub: true }, { key: "fiberG", unit: "g" }, { key: "saltG", unit: "g" },
];
const minerals: (keyof Nutrients)[] = ["calciumMg", "ironMg", "potassiumMg", "magnesiumMg"];

function useWasteContent() {
  const locale = useLocale();
  const [content, setContent] = useState<WasteContent | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    setFailed(false);
    loadWaste(locale).then(
      (c) => alive && setContent(c),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [locale]);
  return { content, failed };
}

function errorKey(e: unknown, fallback: MessageKey = "waste.err.vision"): MessageKey {
  if (!(e instanceof ApiError)) return fallback;
  switch (e.code) {
    case "demo_exhausted":
      return "waste.err.demo";
    case "daily_limit":
      return fallback === "waste.err.recipes" ? "waste.err.recipesLimit" : "waste.err.daily";
    case "not_food":
      return "waste.err.notFood";
    case "photo_limit":
      return "waste.err.photoLimit";
    case "vision_unavailable":
      return "waste.err.unavailable";
    case "photo_too_large":
      return "plate.error.tooLarge";
    case "invalid_photo":
      return "plate.error.invalid";
    case "empty_list":
      return "waste.err.empty";
    default:
      return fallback;
  }
}

type Props = {
  billing: BillingState | null;
  onRead: () => void;
  onSubscribe: () => void;
  onOpenShopping: () => void;
  onOpenRecipe: (slug: string) => void;
  onClose?: (() => void) | null;
};

export function Waste({ billing, onRead, onSubscribe, onOpenShopping, onOpenRecipe, onClose }: Props) {
  const t = useT();
  const [tab, setTab] = useState<"articles" | "pantry">("articles");
  const [article, setArticle] = useState<string | null>(null);
  const showArticle = (slug: string) => {
    setArticle(slug);
    setTab("articles");
  };

  return (
    <section className="panel waste">
      {onClose && (
        <button type="button" className="link back" onClick={onClose}>
          <ArrowLeft size={16} aria-hidden="true" /> {t("common.back")}
        </button>
      )}
      <h2>{t("waste.title")}</h2>
      <p className="muted">{t("waste.intro")}</p>
      <nav className="seg two" aria-label={t("waste.title")}>
        <button className={tab === "articles" ? "on" : undefined} aria-pressed={tab === "articles"} onClick={() => setTab("articles")}>
          {t("waste.tab.articles")}
        </button>
        <button className={tab === "pantry" ? "on" : undefined} aria-pressed={tab === "pantry"} onClick={() => setTab("pantry")}>
          {t("waste.tab.pantry")}
        </button>
      </nav>
      <div hidden={tab !== "articles"}>
        <Articles open={article} onOpen={setArticle} onOpenShopping={onOpenShopping} onOpenRecipe={onOpenRecipe} />
      </div>
      <div hidden={tab !== "pantry"}>
        <Pantry billing={billing} onRead={onRead} onSubscribe={onSubscribe} onOpenShopping={onOpenShopping} onOpenRecipe={onOpenRecipe} onOpenArticle={showArticle} />
      </div>
      <p className="info">{t("waste.notDoctor")}</p>
    </section>
  );
}

// ---------- Artigos ----------

/** A imagem vem da API (R2); sem imagem (ainda), mostra o ícone da categoria. */
function WasteImage({ slug, which, category, className }: { slug: string; which: "before" | "after"; category: WasteCategory; className: string }) {
  const [failed, setFailed] = useState(false);
  const t = useT();
  const Icon = which === "before" ? Recycle : catIcon[category];
  if (failed) {
    return (
      <span className={`${className} placeholder`} role="img" aria-label={t("waste.imageSoon")}>
        <Icon size={28} strokeWidth={2} aria-hidden="true" />
      </span>
    );
  }
  return <img className={className} src={`${API_URL}/waste/${slug}/${which}`} alt="" loading="lazy" onError={() => setFailed(true)} />;
}

function Articles({ open, onOpen, onOpenShopping, onOpenRecipe }: { open: string | null; onOpen: (s: string | null) => void; onOpenShopping: () => void; onOpenRecipe: (s: string) => void }) {
  const t = useT();
  const locale = useLocale();
  const { content, failed } = useWasteContent();
  const [list, setList] = useState<WasteArticleSummary[] | null>(null);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState<WasteCategory | null>(null);

  useEffect(() => {
    api<{ articles: WasteArticleSummary[] }>("GET", "/me/waste/articles").then(
      (r) => setList(r.articles),
      () => setError(true),
    );
  }, []);

  const shown = useMemo(() => (list ?? []).filter((a) => !filter || a.category === filter), [list, filter]);
  if (failed || error) return <p className="error">{t("waste.loadError")}</p>;
  if (!list || !content) return <p className="muted">{t("common.loading")}</p>;

  if (open) return <ArticleDetail slug={open} content={content} onBack={() => onOpen(null)} onOpenShopping={onOpenShopping} onOpenRecipe={onOpenRecipe} />;

  return (
    <div className="stack">
      <div className="chips" role="group" aria-label={t("waste.tab.articles")}>
        <button className={!filter ? "chip on" : "chip"} aria-pressed={!filter} onClick={() => setFilter(null)}>
          {t("waste.filter.all")}
        </button>
        {wasteCategories.map((c) => {
          const Icon = catIcon[c];
          return (
            <button key={c} className={filter === c ? "chip on" : "chip"} aria-pressed={filter === c} onClick={() => setFilter(filter === c ? null : c)}>
              <Icon size={14} aria-hidden="true" /> {t(cat(c))}
            </button>
          );
        })}
      </div>
      {shown.length === 0 ? (
        <p className="muted">{t("waste.empty")}</p>
      ) : (
        <ul className="recipe-list">
          {shown.map((a) => (
            <li key={a.slug}>
              <button type="button" onClick={() => onOpen(a.slug)}>
                <WasteImage slug={a.slug} which="after" category={a.category} className="recipe-thumb" />
                <span className="grow">
                  <span className="recipe-title">{content.articles[a.slug]?.title ?? a.slug}</span>
                  <span className="small">
                    {t("waste.scrapIs", { name: content.articles[a.slug]?.scrap ?? "" })}
                  </span>
                  <span className="small">
                    {t("recipes.minutes", { n: a.prepMin + a.cookMin })} · {formatNumber(locale, a.energyKcal, 0)} kcal · {t(`recipes.diff.${a.difficulty}` as MessageKey)}
                  </span>
                  {(a.conflicts.length > 0 || a.dietConflict) && (
                    <span className="badge risk-4">
                      <TriangleAlert size={12} aria-hidden="true" /> {a.conflicts.length ? a.conflicts.map((c) => t(`allergen.${c}`)).join(", ") : t("recipes.dietShort")}
                    </span>
                  )}
                </span>
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function useKeep() {
  const t = useT();
  return (place: WasteArticleView["keepPlace"], n: number) => t(`waste.keep.${place}` as MessageKey, { n, days: t(n === 1 ? "waste.days.one" : "waste.days.other") });
}

function ArticleDetail({ slug, content, onBack, onOpenShopping, onOpenRecipe }: { slug: string; content: WasteContent; onBack: () => void; onOpenShopping: () => void; onOpenRecipe: (s: string) => void }) {
  const t = useT();
  const locale = useLocale();
  const { content: rc } = useRecipesContent();
  const keepText = useKeep();
  const n = (v: number, d = 1) => formatNumber(locale, v, d);
  const [view, setView] = useState<WasteArticleView | null>(null);
  const [error, setError] = useState(false);
  const [basis, setBasis] = useState<"serving" | "total">("serving");
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const text = content.articles[slug];

  useEffect(() => {
    window.scrollTo({ top: 0 });
    api<WasteArticleView>("GET", `/me/waste/articles/${slug}`).then(setView, () => setError(true));
  }, [slug]);

  if (error) return <p className="error">{t("waste.loadError")}</p>;
  if (!view || !text || !rc) return <p className="muted">{t("common.loading")}</p>;
  return <ArticleBody {...{ view, text, rc, keepText, n, basis, setBasis, note, setNote, busy, setBusy, onBack, onOpenShopping, onOpenRecipe }} />;
}

type BodyProps = {
  view: WasteArticleView;
  text: WasteContent["articles"][string];
  rc: NonNullable<ReturnType<typeof useRecipesContent>["content"]>;
  keepText: ReturnType<typeof useKeep>;
  n: (v: number, d?: number) => string;
  basis: "serving" | "total";
  setBasis: (b: "serving" | "total") => void;
  note: string | null;
  setNote: (s: string | null) => void;
  busy: boolean;
  setBusy: (b: boolean) => void;
  onBack: () => void;
  onOpenShopping: () => void;
  onOpenRecipe: (s: string) => void;
};

function ArticleBody({ view, text, rc, keepText, n, basis, setBasis, note, setNote, busy, setBusy, onBack, onOpenShopping, onOpenRecipe }: BodyProps) {
  const t = useT();
  const locale = useLocale();
  const amount = useAmount(rc);
  const name = (k: string) => rc.ingredients[k] ?? k;

  const addToShopping = async () => {
    setBusy(true);
    setNote(null);
    try {
      const texts = view.ingredients.filter((i) => !ingredientDef(i.key).zero).map((i) => `${name(i.key)} ${amount(i)}`);
      const r = await api<{ added: number; skipped: number }>("POST", "/me/shopping/batch", { texts });
      setNote(t("recipes.shopping.added", { added: r.added, skipped: r.skipped }));
    } catch (e) {
      setNote(e instanceof ApiError && e.code === "list_limit" ? t("recipes.shopping.full") : t("error.generic"));
    } finally {
      setBusy(false);
    }
  };

  const adviceText = (a: Advice) => {
    const p: Record<string, string | number> = { ...a.params };
    if (typeof p.foods === "string") p.foods = p.foods.replace(/ing:(\w+)/g, (_, k: string) => name(k));
    if (typeof p.allergen === "string" && isAllergen(p.allergen)) p.allergen = t(`allergen.${p.allergen}`);
    if (p.diet === "omnivore" || p.diet === "pescatarian" || p.diet === "vegetarian" || p.diet === "vegan") p.diet = t(`diet.${p.diet}`);
    for (const k of ["grams", "carbs", "fiber"]) if (typeof p[k] === "number") p[k] = n(p[k] as number);
    if (typeof p.kcal === "number") p.kcal = n(p.kcal, 0);
    return t(`advice.${a.code}` as MessageKey, p);
  };

  const totals = basis === "serving" ? view.perServing : view.total;
  const sources = [...new Set(view.ingredients.map((i) => i.source).filter((s) => s !== "none"))];
  const KeepIcon = keepIcon[view.keepPlace];
  const stats: { icon: LucideIcon; label: string; value: string }[] = [
    { icon: Clock, label: t("recipes.prep"), value: t("recipes.minutes", { n: view.prepMin }) },
    { icon: Flame, label: t("recipes.cook"), value: view.cookMin ? t("recipes.minutes", { n: view.cookMin }) : "–" },
    { icon: Users, label: t("recipes.servings"), value: String(view.servings) },
    { icon: ChefHat, label: t("recipes.difficulty"), value: t(`recipes.diff.${view.difficulty}` as MessageKey) },
  ];

  return (
    <div className="stack waste-article">
      <button className="link back" onClick={onBack}>
        <ArrowLeft size={16} aria-hidden="true" /> {t("waste.back")}
      </button>

      <div className="waste-pair">
        <figure>
          <WasteImage slug={view.slug} which="before" category={view.category} className="waste-img" />
          <figcaption>
            <span className="small">{t("waste.before")}</span>
            <strong>{text.scrap}</strong>
          </figcaption>
        </figure>
        <figure>
          <WasteImage slug={view.slug} which="after" category={view.category} className="waste-img" />
          <figcaption>
            <span className="small">{t("waste.after")}</span>
            <strong>{text.title}</strong>
          </figcaption>
        </figure>
      </div>

      <h2>{text.title}</h2>
      <p className="muted">{text.description}</p>
      <div className="chips">
        <span className="chip static">
          {(() => {
            const Icon = catIcon[view.category];
            return <Icon size={14} aria-hidden="true" />;
          })()}{" "}
          {t(cat(view.category))}
        </span>
      </div>

      <ul className="stats">
        {stats.map((s) => (
          <li key={s.label}>
            <s.icon size={18} aria-hidden="true" />
            <span className="small">{s.label}</span>
            <strong>{s.value}</strong>
          </li>
        ))}
        <li className="wide">
          <KeepIcon size={18} aria-hidden="true" />
          <span className="small">{t("waste.keepTitle")}</span>
          <strong>{keepText(view.keepPlace, view.keepDays)}</strong>
        </li>
      </ul>

      {view.conflicts.length > 0 && (
        <ul className="advice">
          {view.conflicts.map((a) => (
            <li key={a} className="advice-attention">
              <TriangleAlert size={20} aria-hidden="true" />
              <span>{t("recipes.conflictAllergen", { allergen: t(`allergen.${a}`) })}</span>
            </li>
          ))}
        </ul>
      )}
      {view.dietConflict && (
        <ul className="advice">
          <li className="advice-info">
            <Info size={20} aria-hidden="true" />
            <span>{t("recipes.conflictDiet")}</span>
          </li>
        </ul>
      )}

      <h3>{t("recipes.ingredients")}</h3>
      <ul className="ing-list">
        {view.ingredients.map((i) => (
          <li key={i.key}>
            <details>
              <summary>
                <span className="grow">{name(i.key)}</span>
                <span className="tag">{amount(i)}</span>
              </summary>
              {i.source !== "none" && (
                <p className="small">
                  {t("recipes.line", { kcal: n(i.nutrients.energyKcal, 0), p: n(i.nutrients.proteinG), c: n(i.nutrients.carbsG), f: n(i.nutrients.fatG) })}
                  <br />
                  {t("shop.sourceLabel")}: {t(`shop.source.${i.source}` as MessageKey)}
                  {i.foodName ? ` (${i.foodName})` : ""}
                </p>
              )}
            </details>
          </li>
        ))}
      </ul>

      <h3>{t("recipes.steps")}</h3>
      <ol className="steps">
        {text.steps.map((s, i) => (
          <li key={i}>{formatTemps(locale, s)}</li>
        ))}
      </ol>

      <h3>{t("waste.safetyTitle")}</h3>
      <ul className="advice">
        <li className="advice-attention">
          <ShieldCheck size={20} aria-hidden="true" />
          <span>{text.safety}</span>
        </li>
        <li className="advice-info">
          <Info size={20} aria-hidden="true" />
          <span>{text.keep}</span>
        </li>
      </ul>
      <p className="small">{t("waste.generalSafety")}</p>
      <RelatedHazards slugs={view.hazards} />

      <div className="row">
        <button className="btn" disabled={busy} onClick={() => void addToShopping()}>
          <ShoppingCart size={20} aria-hidden="true" /> {t("recipes.shopping.add")}
        </button>
      </div>
      {note && (
        <p className="info" role="status">
          {note}{" "}
          <button className="link" onClick={onOpenShopping}>
            {t("waste.shopping.open")}
          </button>
        </p>
      )}

      {view.compare && (
        <>
          <h3>{t("waste.compare.title")}</h3>
          <table className="compare">
            <thead>
              <tr>
                <th scope="col" />
                <th scope="col">{t("waste.compare.scrap")}</th>
                <th scope="col">{t("waste.compare.whole")}</th>
              </tr>
            </thead>
            <tbody>
              {[...mainNutrients.filter((m) => m.key !== "saturatedFatG" && m.key !== "sugarsG"), ...minerals.map((key) => ({ key, unit: "mg" }))].map(({ key, unit }) => {
                const a = view.compare!.scrap.per100g[key];
                const b = view.compare!.whole.per100g[key];
                const more = (view.compare!.higher as string[]).includes(key);
                const f = (v: number | null | undefined) => (typeof v === "number" ? `${n(v, unit === "kcal" || v >= 10 ? 0 : 1)} ${unit}` : "–");
                return (
                  <tr key={key}>
                    <th scope="row">{t(`nutrient.${key}` as MessageKey)}</th>
                    <td className={more ? "more" : undefined}>{f(a)}</td>
                    <td>{f(b)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="small">{view.compare.scrap.name} · {view.compare.whole.name}</p>
          <p className="info">
            {view.compare.higher.length
              ? t("waste.compare.higher", { list: view.compare.higher.map((k) => t(`nutrient.${k}` as MessageKey)).join(", ") })
              : t("waste.compare.same")}
          </p>
          <p className="small">{t("waste.compare.note")}</p>
        </>
      )}

      <h3>{t("recipes.nutrition")}</h3>
      <nav className="seg two" aria-label={t("recipes.nutrition")}>
        <button className={basis === "serving" ? "on" : undefined} aria-pressed={basis === "serving"} onClick={() => setBasis("serving")}>
          {t("recipes.perServing")}
        </button>
        <button className={basis === "total" ? "on" : undefined} aria-pressed={basis === "total"} onClick={() => setBasis("total")}>
          {t("recipes.total")}
        </button>
      </nav>
      <dl className="nutrients">
        {mainNutrients.map(({ key, unit, sub }) => (
          <div key={key} className={sub ? "sub" : undefined}>
            <dt>{t(`nutrient.${key}` as MessageKey)}</dt>
            <dd>
              {n(totals[key], unit === "kcal" ? 0 : 1)} {unit}
            </dd>
          </div>
        ))}
      </dl>
      <dl className="nutrients">
        {minerals.map((key) => (
          <div key={key}>
            <dt>{t(`nutrient.${key}` as MessageKey)}</dt>
            <dd>{n(totals[key], totals[key] < 10 ? 1 : 0)} mg</dd>
          </div>
        ))}
      </dl>
      <p className="small">{t("recipes.calcNote")}</p>
      {view.ingredients.some((i) => i.gapFilled) && <p className="small">{t("shop.gapNote")}</p>}
      <p className="small">
        {t("shop.sourceLabel")}: {sources.map((s) => t(`shop.source.${s}` as MessageKey)).join(" · ")}
      </p>

      {view.advice.length > 0 && (
        <>
          <h3>{t("plate.advice")}</h3>
          <ul className="advice">
            {view.advice.map((a, i) => {
              const Icon = levelIcon[a.level];
              return (
                <li key={i} className={`advice-${a.level}`}>
                  <Icon size={20} aria-hidden="true" />
                  <span>{adviceText(a)}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <p className="small">{view.usedHealthData ? t("recipes.healthUsed") : t("plate.healthHint")}</p>

      {view.relatedRecipes.length > 0 && (
        <>
          <h3>{t("waste.related")}</h3>
          <ul className="recipe-list">
            {view.relatedRecipes.map((slug) => (
              <li key={slug}>
                <button type="button" onClick={() => onOpenRecipe(slug)}>
                  <span className="grow">
                    <span className="recipe-title">{rc.recipes[slug]?.title ?? slug}</span>
                    <span className="small">{t("waste.openRecipe")}</span>
                  </span>
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

// ---------- O frigorífico e a despensa por foto ----------

type PantryProps = {
  billing: BillingState | null;
  onRead: () => void;
  onSubscribe: () => void;
  onOpenShopping: () => void;
  onOpenRecipe: (slug: string) => void;
  onOpenArticle: (slug: string) => void;
};

function Pantry({ billing, onRead, onSubscribe, onOpenShopping, onOpenRecipe, onOpenArticle }: PantryProps) {
  const t = useT();
  const { content: wc } = useWasteContent();
  const { content: rc } = useRecipesContent();
  const [scan, setScan] = useState<WasteScanView | null>(null);
  const [history, setHistory] = useState<WasteScanSummary[]>([]);
  const [busy, setBusy] = useState<"photo" | "recipes" | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);
  const [count, setCount] = useState<1 | 2 | 3>(2);
  const [draft, setDraft] = useState("");
  const [manual, setManual] = useState("");
  const area = useRef<PantryArea>("fridge");
  const input = useRef<HTMLInputElement>(null);
  const demo = billing && !billing.subscription.active ? billing.demo.product : null;

  const loadHistory = () => api<WasteScanSummary[]>("GET", "/me/waste/scans").then(setHistory, () => undefined);
  useEffect(() => {
    void loadHistory();
  }, []);

  const pick = (a: PantryArea) => {
    area.current = a;
    input.current?.click();
  };

  const onFile = async (el: HTMLInputElement) => {
    const file = el.files?.[0];
    el.value = "";
    if (!file) return;
    setError(null);
    setBusy("photo");
    try {
      const blob = await shrink(file);
      const url = `/me/waste/scans?area=${area.current}${scan ? `&scan=${scan.id}` : ""}`;
      const fresh = !scan;
      setScan(await apiUpload<WasteScanView>(url, blob));
      if (fresh) onRead();
      void loadHistory();
    } catch (e) {
      setError(errorKey(e));
    } finally {
      setBusy(null);
    }
  };

  const saveItems = async (items: PantryItem[]) => {
    if (!scan) return;
    const prev = scan;
    setScan({ ...scan, items });
    try {
      setScan(await api<WasteScanView>("PUT", `/me/waste/scans/${scan.id}/items`, { items: items.map(({ id, name, qty, useSoon, area: a }) => ({ id, name, qty, useSoon, area: a })) }));
    } catch (e) {
      setScan(prev);
      setError(errorKey(e, "error.generic" as MessageKey));
    }
  };

  const addItem = (name: string) => {
    const clean = name.replace(/\s+/g, " ").trim();
    if (!clean || !scan || scan.items.length >= WASTE_LIMITS.maxItems) return;
    setDraft("");
    void saveItems([...scan.items, { id: `new_${Date.now()}`, name: clean, key: null, area: "fridge", qty: null, useSoon: false }]);
  };

  const startManual = async () => {
    const names = manual.split(/[,\n;]+/).map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, WASTE_LIMITS.maxItems);
    if (names.length === 0) return;
    setError(null);
    try {
      setScan(await api<WasteScanView>("POST", "/me/waste/scans/manual", { items: names.map((name) => ({ name })) }));
      setManual("");
      void loadHistory();
    } catch (e) {
      setError(errorKey(e, "error.generic" as MessageKey));
    }
  };

  const makeRecipes = async () => {
    if (!scan) return;
    setError(null);
    setBusy("recipes");
    try {
      setScan(await api<WasteScanView>("POST", `/me/waste/scans/${scan.id}/recipes`, { count }));
      void loadHistory();
    } catch (e) {
      setError(errorKey(e, "waste.err.recipes"));
    } finally {
      setBusy(null);
    }
  };

  const open = async (id: string) => {
    setError(null);
    try {
      setScan(await api<WasteScanView>("GET", `/me/waste/scans/${id}`));
    } catch {
      setError("waste.loadError");
    }
  };

  const remove = async (id?: string) => {
    await api("DELETE", id ? `/me/waste/scans/${id}` : "/me/waste/scans").catch(() => undefined);
    if (!id || scan?.id === id) setScan(null);
    void loadHistory();
  };

  const canAddPhoto = !scan || scan.photos < WASTE_LIMITS.maxPhotosPerScan;
  const subscribe = error === "waste.err.demo" && (
    <button className="btn secondary" onClick={onSubscribe}>
      {t("waste.subscribe")}
    </button>
  );

  return (
    <div className="stack">
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => void onFile(e.currentTarget)} />

      {!scan && (
        <>
          <p className="muted">{t("waste.pantry.intro")}</p>
          <p className="small">
            <ShieldCheck size={14} aria-hidden="true" /> {t("waste.photosNotKept")}
          </p>
        </>
      )}
      {demo && <p className="small">{t("waste.demoLeft", { n: Math.max(0, demo.limit - demo.used), max: WASTE_LIMITS.maxPhotosPerScan })}</p>}

      {canAddPhoto && (
        <>
          <div className="row">
            <button className="btn" disabled={busy !== null} onClick={() => pick("fridge")}>
              <Camera size={20} aria-hidden="true" /> {t("waste.photo.fridge")}
            </button>
            <button className="btn secondary" disabled={busy !== null} onClick={() => pick("pantry")}>
              <Camera size={20} aria-hidden="true" /> {t("waste.photo.pantry")}
            </button>
          </div>
          <p className="small">{t("waste.photo.tip", { n: WASTE_LIMITS.maxPhotosPerScan })}</p>
        </>
      )}
      {busy === "photo" && (
        <p className="muted" role="status">
          {t("waste.reading")}
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {t(error)} {subscribe}
        </p>
      )}

      {!scan && (
        <>
          <label className="block">
            <span className="small">{t("waste.items.add")}</span>
            <textarea rows={2} value={manual} placeholder={t("waste.items.placeholder")} onChange={(e) => setManual(e.target.value)} />
          </label>
          <button className="btn secondary" disabled={!manual.trim()} onClick={() => void startManual()}>
            <Plus size={18} aria-hidden="true" /> {t("waste.manual.button")}
          </button>
        </>
      )}

      {scan && wc && rc && (
        <ScanBody
          scan={scan}
          wc={wc}
          rc={rc}
          draft={draft}
          setDraft={setDraft}
          addItem={addItem}
          saveItems={saveItems}
          count={count}
          setCount={setCount}
          busy={busy}
          makeRecipes={makeRecipes}
          onOpenShopping={onOpenShopping}
          onOpenRecipe={onOpenRecipe}
          onOpenArticle={onOpenArticle}
          onNew={() => {
            setScan(null);
            setError(null);
          }}
        />
      )}

      {history.length > 0 && (
        <>
          <h3>{t("waste.history.title")}</h3>
          <ul className="recipe-list">
            {history.map((h) => (
              <li key={h.id}>
                <button type="button" onClick={() => void open(h.id)}>
                  <span className="grow">
                    <span className="recipe-title">{new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(h.createdAt))}</span>
                    <span className="small">{t("waste.history.item", { items: h.items, recipes: h.recipes })}</span>
                  </span>
                  <span
                    role="button"
                    tabIndex={0}
                    className="icon-btn"
                    aria-label={t("waste.history.delete")}
                    onClick={(e) => {
                      e.stopPropagation();
                      void remove(h.id);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.stopPropagation();
                        e.preventDefault();
                        void remove(h.id);
                      }
                    }}
                  >
                    <Trash2 size={18} aria-hidden="true" />
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <button className="link" onClick={() => void remove()}>
            {t("waste.history.deleteAll")}
          </button>
        </>
      )}
    </div>
  );
}

type ScanBodyProps = {
  scan: WasteScanView;
  wc: WasteContent;
  rc: NonNullable<ReturnType<typeof useRecipesContent>["content"]>;
  draft: string;
  setDraft: (s: string) => void;
  addItem: (s: string) => void;
  saveItems: (items: PantryItem[]) => Promise<void>;
  count: 1 | 2 | 3;
  setCount: (n: 1 | 2 | 3) => void;
  busy: "photo" | "recipes" | null;
  makeRecipes: () => Promise<void>;
  onOpenShopping: () => void;
  onOpenRecipe: (slug: string) => void;
  onOpenArticle: (slug: string) => void;
  onNew: () => void;
};

function ScanBody({ scan, wc, rc, draft, setDraft, addItem, saveItems, count, setCount, busy, makeRecipes, onOpenShopping, onOpenRecipe, onOpenArticle, onNew }: ScanBodyProps) {
  const t = useT();
  const name = (k: string) => rc.ingredients[k] ?? k;
  return (
    <>
      <div className="row between">
        <h3>{t("waste.items.title")}</h3>
        <button className="link" onClick={onNew}>
          <Plus size={14} aria-hidden="true" /> {t("waste.new")}
        </button>
      </div>
      <p className="small">{t("waste.items.hint")}</p>
      {scan.items.length === 0 ? (
        <p className="muted">{t("waste.items.empty")}</p>
      ) : (
        <ul className="waste-items">
          {scan.items.map((i) => (
            <li key={i.id}>
              <span className="grow">
                <strong>{i.name}</strong>
                <span className="small">
                  {i.qty ? `${i.qty} · ` : ""}
                  {t(`waste.area.${i.area}` as MessageKey)}
                </span>
              </span>
              <button
                className={i.useSoon ? "chip on" : "chip"}
                aria-pressed={i.useSoon}
                onClick={() => void saveItems(scan.items.map((x) => (x.id === i.id ? { ...x, useSoon: !x.useSoon } : x)))}
              >
                <Clock size={14} aria-hidden="true" /> {t("waste.useSoon")}
              </button>
              <button className="icon-btn" aria-label={t("waste.items.remove", { name: i.name })} onClick={() => void saveItems(scan.items.filter((x) => x.id !== i.id))}>
                <X size={18} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          addItem(draft);
        }}
      >
        <label className="grow">
          <span className="sr-only">{t("waste.items.add")}</span>
          <input type="text" value={draft} maxLength={WASTE_LIMITS.maxNameLength} placeholder={t("waste.items.placeholder")} onChange={(e) => setDraft(e.target.value)} />
        </label>
        <button className="btn secondary" type="submit" disabled={!draft.trim()}>
          <Plus size={18} aria-hidden="true" /> {t("waste.items.add")}
        </button>
      </form>
      <p className="small">{t("waste.generalSafety")}</p>

      <h3>{t("waste.make.title")}</h3>
      <p className="small">{t("waste.make.howMany")}</p>
      <nav className="seg" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }} aria-label={t("waste.make.howMany")}>
        {([1, 2, 3] as const).map((n) => (
          <button key={n} className={count === n ? "on" : undefined} aria-pressed={count === n} onClick={() => setCount(n)}>
            {t(`waste.count.${n}` as MessageKey)}
          </button>
        ))}
      </nav>
      <button className="btn" disabled={busy !== null || scan.items.length === 0} onClick={() => void makeRecipes()}>
        <ChefHat size={20} aria-hidden="true" /> {busy === "recipes" ? t("waste.make.busy") : scan.suggestions ? t("waste.make.again") : t("waste.make.button")}
      </button>

      {scan.suggestions && (
        <>
          <h3>{t("waste.recipes.title")}</h3>
          {scan.suggestions.recipes.map((r, i) => (
            <GeneratedRecipe key={`${scan.suggestions!.createdAt}:${i}`} recipe={r} onOpenShopping={onOpenShopping} />
          ))}
          <p className="small">{t("waste.recipe.aiNote")}</p>
        </>
      )}

      {scan.articles.length > 0 && (
        <>
          <h3>{t("waste.articles.title")}</h3>
          <ul className="recipe-list">
            {scan.articles.map((a) => (
              <li key={a.slug}>
                <button type="button" onClick={() => onOpenArticle(a.slug)}>
                  <span className="grow">
                    <span className="recipe-title">{wc.articles[a.slug]?.title ?? a.slug}</span>
                    <span className="small">{t("waste.articles.from", { food: name(a.from).toLowerCase() })}</span>
                  </span>
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {scan.matches.length > 0 && (
        <>
          <h3>{t("waste.matches.title")}</h3>
          <ul className="recipe-list">
            {scan.matches.map((m) => (
              <li key={m.slug}>
                <button type="button" onClick={() => onOpenRecipe(m.slug)}>
                  <span className="grow">
                    <span className="recipe-title">{rc.recipes[m.slug]?.title ?? m.slug}</span>
                    <span className="small">
                      {m.missing.length === 0 ? t("waste.matches.ready") : t("waste.matches.have", { have: m.have, total: m.total })}
                    </span>
                    {m.missing.length > 0 && <span className="small">{t("waste.matches.missing", { list: m.missing.map(name).join(", ") })}</span>}
                  </span>
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function GeneratedRecipe({ recipe: r, onOpenShopping }: { recipe: WasteRecipe; onOpenShopping: () => void }) {
  const t = useT();
  const locale = useLocale();
  const n = (v: number, d = 1) => formatNumber(locale, v, d);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const missing = r.ingredients.filter((i) => !i.have);

  const amount = (i: WasteRecipe["ingredients"][number]) => {
    const liquid = i.key !== null && Boolean(ingredientDef(i.key as IngredientKey).liquid);
    const base =
      i.grams === null
        ? null
        : locale === "en-US"
          ? liquid
            ? `${n(i.grams / 29.57, i.grams < 100 ? 1 : 0)} fl oz`
            : i.grams >= 454
              ? `${n(i.grams / 453.6, 1)} lb`
              : `${n(i.grams / 28.35, i.grams < 100 ? 1 : 0)} oz`
          : `${n(i.grams, 0)} ${liquid ? "ml" : "g"}`;
    return i.qty && base ? `${i.qty} (${base})` : (i.qty ?? base ?? "");
  };

  const addMissing = async () => {
    setBusy(true);
    setNote(null);
    try {
      const texts = missing.map((i) => `${i.name} ${amount(i)}`.trim());
      const res = await api<{ added: number; skipped: number }>("POST", "/me/shopping/batch", { texts });
      setNote(t("recipes.shopping.added", { added: res.added, skipped: res.skipped }));
    } catch (e) {
      setNote(e instanceof ApiError && e.code === "list_limit" ? t("recipes.shopping.full") : t("error.generic"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="waste-recipe">
      <h4>{r.title}</h4>
      <p className="muted">{r.description}</p>
      <ul className="stats">
        <li>
          <Clock size={18} aria-hidden="true" />
          <span className="small">{t("recipes.prep")} + {t("recipes.cook")}</span>
          <strong>{t("recipes.minutes", { n: r.prepMin + r.cookMin })}</strong>
        </li>
        <li>
          <Users size={18} aria-hidden="true" />
          <span className="small">{t("recipes.servings")}</span>
          <strong>{r.servings}</strong>
        </li>
      </ul>
      {r.usesFirst.length > 0 && <p className="info">{t("waste.recipe.usesFirst", { list: r.usesFirst.join(", ") })}</p>}
      {r.conflicts.length > 0 && (
        <ul className="advice">
          {r.conflicts.map((a) => (
            <li key={a} className="advice-attention">
              <TriangleAlert size={20} aria-hidden="true" />
              <span>{t("waste.recipe.conflict", { allergen: t(`allergen.${a}`) })}</span>
            </li>
          ))}
        </ul>
      )}
      {r.dietConflict && (
        <ul className="advice">
          <li className="advice-info">
            <Info size={20} aria-hidden="true" />
            <span>{t("recipes.conflictDiet")}</span>
          </li>
        </ul>
      )}

      <h5>{t("recipes.ingredients")}</h5>
      <ul className="ing-list">
        {r.ingredients.map((i, k) => (
          <li key={k}>
            <div className="ing-row">
              {i.have ? <CircleCheck size={18} aria-hidden="true" className="ok" /> : <ShoppingCart size={18} aria-hidden="true" className="buy" />}
              <span className="grow">{i.name}</span>
              <span className="tag">{amount(i)}</span>
              <span className={i.have ? "badge risk-1" : "badge risk-3"}>{i.have ? t("waste.recipe.have") : t("waste.recipe.missing")}</span>
            </div>
          </li>
        ))}
      </ul>

      <h5>{t("recipes.steps")}</h5>
      <ol className="steps">
        {r.steps.map((s, i) => (
          <li key={i}>{formatTemps(locale, s)}</li>
        ))}
      </ol>
      {r.safety && (
        <ul className="advice">
          <li className="advice-attention">
            <ShieldCheck size={20} aria-hidden="true" />
            <span>{r.safety}</span>
          </li>
        </ul>
      )}

      <p className="small">
        {r.perServing
          ? t("waste.recipe.perServing", { kcal: n(r.perServing.energyKcal, 0), p: n(r.perServing.proteinG), c: n(r.perServing.carbsG), f: n(r.perServing.fatG) })
          : t("waste.recipe.noNutrition")}
      </p>
      {r.perServing && r.partial && <p className="small">{t("waste.recipe.partial")}</p>}

      {missing.length > 0 ? (
        <button className="btn secondary" disabled={busy} onClick={() => void addMissing()}>
          <ShoppingCart size={20} aria-hidden="true" /> {t("waste.recipe.addMissing")}
        </button>
      ) : (
        <p className="small">
          <ImageIcon size={0} aria-hidden="true" />
          {t("waste.recipe.nothingMissing")}
        </p>
      )}
      {note && (
        <p className="info" role="status">
          {note}{" "}
          <button className="link" onClick={onOpenShopping}>
            {t("waste.shopping.open")}
          </button>
        </p>
      )}
    </article>
  );
}
