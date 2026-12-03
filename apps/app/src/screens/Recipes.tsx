/**
 * Módulo 5: receitas.
 *
 * Analogia: um livro de receitas com índice por categorias. Cada receita mostra os ingredientes com os
 * nutrientes de cada um (lidos das tabelas oficiais), o valor do prato, e quatro botões: favorita, gostei,
 * quero experimentar e partilhar. Os ingredientes vão para a lista de compras do Supermercado (Módulo 4).
 * Informação para aprender: nunca doses nem planos. Os dados de saúde ficam na API, que só devolve os avisos.
 */
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft, Baby, Bookmark, ChefHat, ChevronRight, CandyOff, CircleCheck, Clock, Coffee, CupSoda, Droplet, Feather, Flame, GlassWater, Heart, Info,
  Leaf, MilkOff, PiggyBank, Search, Share2, ShoppingCart, Soup, Sprout, Star, Timer, TriangleAlert, Users, UtensilsCrossed, Wallet, WheatOff, Wind,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { formatNumber, type MessageKey } from "@nutaveo/i18n";
import { formatTemps, loadRecipes, type RecipesContent } from "@nutaveo/i18n/recipes";
import {
  allergens as allAllergens,
  ingredientDef,
  isAllergen,
  recipeCategories,
  type Advice,
  type Nutrients,
  type PriceBand,
  type RecipeCategory,
  type RecipeIngredientView,
  type RecipeState,
  type RecipeSummary,
  type RecipeView,
} from "@nutaveo/domain";
import { API_URL, ApiError, api } from "../api";
import { useLocale, useT } from "../i18n";
import { RelatedHazards } from "../hazards/RelatedHazards";

const catIcon: Record<RecipeCategory, LucideIcon> = {
  traditional: UtensilsCrossed, vegetarian: Leaf, vegan: Sprout, budget: PiggyBank, quick: Timer, kids: Baby, low_calorie: Feather,
  juices: GlassWater, smoothies: CupSoda, teas: Coffee, diabetic: Droplet, lactose_free: MilkOff, gluten_free: WheatOff, sugar_free: CandyOff,
  sauces: Soup, air_fryer: Wind, infused_waters: GlassWater,
};
const catKey = (c: RecipeCategory) => `recipes.cat.${c}` as MessageKey;
const levelIcon = { attention: TriangleAlert, info: Info, good: CircleCheck } as const;

type Mark = keyof RecipeState;
const marks: { id: Mark; icon: LucideIcon; label: MessageKey; filter: MessageKey }[] = [
  { id: "favorite", icon: Star, label: "recipes.favorite", filter: "recipes.filter.favorite" },
  { id: "liked", icon: Heart, label: "recipes.liked", filter: "recipes.filter.liked" },
  { id: "toTry", icon: Bookmark, label: "recipes.toTry", filter: "recipes.filter.toTry" },
];

const mainNutrients: { key: keyof Nutrients; unit: string; sub?: boolean }[] = [
  { key: "energyKcal", unit: "kcal" }, { key: "proteinG", unit: "g" }, { key: "carbsG", unit: "g" }, { key: "sugarsG", unit: "g", sub: true },
  { key: "fatG", unit: "g" }, { key: "saturatedFatG", unit: "g", sub: true }, { key: "fiberG", unit: "g" }, { key: "saltG", unit: "g" },
];
const minerals: (keyof Nutrients)[] = ["calciumMg", "ironMg", "potassiumMg", "magnesiumMg"];

/** Sem acentos nem maiúsculas, para a pesquisa achar "sopa" em "Sópa". */
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function useRecipesContent() {
  const locale = useLocale();
  const [content, setContent] = useState<RecipesContent | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    setFailed(false);
    loadRecipes(locale).then(
      (c) => alive && setContent(c),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [locale]);
  return { content, failed };
}

function usePrice() {
  const locale = useLocale();
  const t = useT();
  return (p: PriceBand) => {
    const f = new Intl.NumberFormat(locale, { style: "currency", currency: p.currency, minimumFractionDigits: 0, maximumFractionDigits: 2 });
    return t("recipes.priceRange", { min: f.format(p.minMinor / 100), max: f.format(p.maxMinor / 100) });
  };
}

/** Quantidade: gramas/ml (oz e fl oz nos EUA) ou medida de cozinha com o peso ao lado. */
export function useAmount(content: RecipesContent) {
  const locale = useLocale();
  return (line: Pick<RecipeIngredientView, "key" | "grams" | "qty">): string => {
    const liquid = Boolean(ingredientDef(line.key).liquid);
    const metric = `${formatNumber(locale, line.grams, 0)} ${liquid ? "ml" : "g"}`;
    const base =
      locale === "en-US"
        ? liquid
          ? `${formatNumber(locale, line.grams / 29.57, line.grams < 100 ? 1 : 0)} fl oz`
          : line.grams >= 454
            ? `${formatNumber(locale, line.grams / 453.6, 1)} lb`
            : `${formatNumber(locale, line.grams / 28.35, line.grams < 100 ? 1 : 0)} oz`
        : metric;
    if (!line.qty) return base;
    const unit = content.units[line.qty.unit];
    const label = unit ? (line.qty.n === 1 ? unit.one : unit.other) : "";
    return `${formatNumber(locale, line.qty.n, 1)} ${label} (${base})`;
  };
}

type Props = {
  country: string | null;
  /** Abre o ecrã da lista de compras do Supermercado. */
  onOpenShopping: () => void;
  /** Categoria já escolhida ao abrir (ex.: "diabetic", a partir do Módulo 8). */
  initialCategory?: RecipeCategory;
  /** Receita já aberta (ex.: a partir do Módulo 7). */
  initialSlug?: string;
  /** Volta ao ecrã de onde veio (quando foi aberto a partir de outro módulo). */
  onClose?: (() => void) | null;
};

export function Recipes({ onOpenShopping, initialCategory, initialSlug, onClose }: Props) {
  const t = useT();
  const locale = useLocale();
  const { content, failed } = useRecipesContent();
  const [list, setList] = useState<RecipeSummary[] | null>(null);
  const [error, setError] = useState(false);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<RecipeCategory | null>(initialCategory ?? null);
  const [mark, setMark] = useState<Mark | null>(null);
  const [open, setOpen] = useState<string | null>(initialSlug ?? null);
  const price = usePrice();

  useEffect(() => {
    api<{ recipes: RecipeSummary[] }>("GET", "/me/recipes").then(
      (r) => setList(r.recipes),
      () => setError(true),
    );
  }, []);

  const onState = (slug: string, state: RecipeState) => setList((l) => l && l.map((r) => (r.slug === slug ? { ...r, state } : r)));

  const shown = useMemo(() => {
    if (!list || !content) return [];
    const needle = plain(q.trim());
    return list.filter((r) => {
      if (cat && !r.categories.includes(cat)) return false;
      if (mark && !r.state[mark]) return false;
      if (needle && !plain(content.recipes[r.slug]?.title ?? "").includes(needle)) return false;
      return true;
    });
  }, [list, content, q, cat, mark]);

  if (failed || error) return <p className="error">{t("recipes.loadError")}</p>;
  if (!list || !content) return <p className="muted">{t("common.loading")}</p>;

  const current = open ? list.find((r) => r.slug === open) : null;
  if (current) {
    return <RecipeDetail summary={current} content={content} onBack={() => setOpen(null)} onState={onState} onOpenShopping={onOpenShopping} />;
  }

  return (
    <section className="panel recipes">
      {onClose && (
        <button type="button" className="link back" onClick={onClose}>
          <ArrowLeft size={16} aria-hidden="true" /> {t("common.back")}
        </button>
      )}
      <h2>{t("recipes.title")}</h2>
      <p className="muted">{t("recipes.intro")}</p>
      <label className="search">
        <Search size={18} aria-hidden="true" />
        <span className="sr-only">{t("recipes.search")}</span>
        <input type="search" value={q} placeholder={t("recipes.search")} onChange={(e) => setQ(e.target.value)} />
      </label>

      <div className="chips" role="group" aria-label={t("recipes.filter.all")}>
        <button className={!mark ? "chip on" : "chip"} aria-pressed={!mark} onClick={() => setMark(null)}>
          {t("recipes.filter.all")}
        </button>
        {marks.map((m) => (
          <button key={m.id} className={mark === m.id ? "chip on" : "chip"} aria-pressed={mark === m.id} onClick={() => setMark(mark === m.id ? null : m.id)}>
            <m.icon size={14} aria-hidden="true" /> {t(m.filter)}
          </button>
        ))}
      </div>
      <div className="chips" role="group" aria-label={t("recipes.categories")}>
        {recipeCategories.map((c) => {
          const Icon = catIcon[c];
          return (
            <button key={c} className={cat === c ? "chip on" : "chip"} aria-pressed={cat === c} onClick={() => setCat(cat === c ? null : c)}>
              <Icon size={14} aria-hidden="true" /> {t(catKey(c))}
            </button>
          );
        })}
      </div>

      {shown.length === 0 ? (
        <p className="muted">{t("recipes.empty")}</p>
      ) : (
        <ul className="recipe-list">
          {shown.map((r) => (
            <li key={r.slug}>
              <button type="button" onClick={() => setOpen(r.slug)}>
                <RecipeImage slug={r.slug} category={r.categories[0]!} className="recipe-thumb" />
                <span className="grow">
                  <span className="recipe-title">{content.recipes[r.slug]?.title ?? r.slug}</span>
                  <span className="small">
                    {t("recipes.minutes", { n: r.prepMin + r.cookMin })} · {formatNumber(locale, r.energyKcal, 0)} kcal · {t(`recipes.diff.${r.difficulty}` as MessageKey)}
                  </span>
                  <span className="small">{price(r.price)}</span>
                  {(r.conflicts.length > 0 || r.dietConflict) && (
                    <span className="badge risk-4">
                      <TriangleAlert size={12} aria-hidden="true" /> {r.conflicts.length ? r.conflicts.map((a) => t(`allergen.${a}`)).join(", ") : t("recipes.dietShort")}
                    </span>
                  )}
                </span>
                <span className="recipe-marks" aria-hidden="true">
                  {marks.filter((m) => r.state[m.id]).map((m) => <m.icon key={m.id} size={16} />)}
                </span>
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** A imagem vem da API; sem imagem (ainda), mostra o ícone da categoria. */
function RecipeImage({ slug, category, className }: { slug: string; category: RecipeCategory; className: string }) {
  const [failed, setFailed] = useState(false);
  const Icon = catIcon[category];
  if (failed) {
    return (
      <span className={`${className} placeholder`} aria-hidden="true">
        <Icon size={28} strokeWidth={2} />
      </span>
    );
  }
  return <img className={className} src={`${API_URL}/recipes/${slug}/image`} alt="" loading="lazy" onError={() => setFailed(true)} />;
}

type DetailProps = {
  summary: RecipeSummary;
  content: RecipesContent;
  onBack: () => void;
  onState: (slug: string, s: RecipeState) => void;
  onOpenShopping: () => void;
};

function RecipeDetail({ summary, content, onBack, onState, onOpenShopping }: DetailProps) {
  const t = useT();
  const locale = useLocale();
  const price = usePrice();
  const amount = useAmount(content);
  const n = (v: number, d = 1) => formatNumber(locale, v, d);
  const [view, setView] = useState<RecipeView | null>(null);
  const [error, setError] = useState(false);
  const [basis, setBasis] = useState<"serving" | "total">("serving");
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const text = content.recipes[summary.slug];

  useEffect(() => {
    window.scrollTo({ top: 0 });
    api<RecipeView>("GET", `/me/recipes/${summary.slug}`).then(setView, () => setError(true));
  }, [summary.slug]);

  if (error) return <p className="error">{t("recipes.loadError")}</p>;
  if (!view || !text) return <p className="muted">{t("common.loading")}</p>;

  const state = summary.state;
  const toggle = async (m: Mark) => {
    const next = { ...state, [m]: !state[m] };
    onState(summary.slug, next);
    try {
      onState(summary.slug, await api<RecipeState>("PUT", `/me/recipes/${summary.slug}/state`, { [m]: next[m] }));
    } catch {
      onState(summary.slug, state);
    }
  };

  const share = async () => {
    const message = t("recipes.shareText", { title: text.title });
    try {
      if (navigator.share) await navigator.share({ title: text.title, text: message, url: location.origin });
      else {
        await navigator.clipboard.writeText(`${message} ${location.origin}`);
        setNote(t("recipes.copied"));
      }
    } catch {
      // a pessoa fechou a janela de partilha: sem problema.
    }
  };

  const addToShopping = async () => {
    setBusy(true);
    setNote(null);
    try {
      const texts = view.ingredients.filter((i) => !ingredientDef(i.key).zero).map((i) => `${content.ingredients[i.key] ?? i.key} ${amount(i)}`);
      const r = await api<{ added: number; skipped: number }>("POST", "/me/shopping/batch", { texts });
      setNote(t("recipes.shopping.added", { added: r.added, skipped: r.skipped }));
    } catch (e) {
      setNote(e instanceof ApiError && e.code === "list_limit" ? t("recipes.shopping.full") : t("error.generic"));
    } finally {
      setBusy(false);
    }
  };

  const names = (s: string) => s.replace(/ing:(\w+)/g, (_, k: string) => content.ingredients[k] ?? k);
  const adviceText = (a: Advice) => {
    const p: Record<string, string | number> = { ...a.params };
    if (typeof p.foods === "string") p.foods = names(p.foods);
    if (typeof p.allergen === "string" && isAllergen(p.allergen)) p.allergen = t(`allergen.${p.allergen}`);
    if (p.diet === "omnivore" || p.diet === "pescatarian" || p.diet === "vegetarian" || p.diet === "vegan") p.diet = t(`diet.${p.diet}`);
    for (const k of ["grams", "carbs", "fiber"]) if (typeof p[k] === "number") p[k] = n(p[k] as number);
    if (typeof p.kcal === "number") p.kcal = n(p.kcal, 0);
    return t(`advice.${a.code}` as MessageKey, p);
  };

  const totals = basis === "serving" ? view.perServing : view.total;
  const allergensFound = allAllergens.filter((a) => view.allergens.includes(a));
  const sources = [...new Set(view.ingredients.map((i) => i.source).filter((s) => s !== "none"))];
  const stats: { icon: LucideIcon; label: string; value: string }[] = [
    { icon: Clock, label: t("recipes.prep"), value: t("recipes.minutes", { n: view.prepMin }) },
    { icon: Flame, label: t("recipes.cook"), value: view.cookMin ? t("recipes.minutes", { n: view.cookMin }) : "–" },
    { icon: Users, label: t("recipes.servings"), value: String(view.servings) },
    { icon: ChefHat, label: t("recipes.difficulty"), value: t(`recipes.diff.${view.difficulty}` as MessageKey) },
  ];

  return (
    <section className="panel recipe">
      <button className="link back" onClick={onBack}>
        <ArrowLeft size={16} aria-hidden="true" /> {t("recipes.back")}
      </button>
      <RecipeImage slug={view.slug} category={view.categories[0]!} className="recipe-hero" />
      <h2>{text.title}</h2>
      <p className="muted">{text.description}</p>
      <div className="chips">
        {view.categories.map((c) => {
          const Icon = catIcon[c];
          return (
            <span key={c} className="chip static">
              <Icon size={14} aria-hidden="true" /> {t(catKey(c))}
            </span>
          );
        })}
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
          <Wallet size={18} aria-hidden="true" />
          <span className="small">{t("recipes.priceNote")}</span>
          <strong>{price(view.price)}</strong>
        </li>
      </ul>

      <div className="actions" role="group">
        {marks.map((m) => (
          <button key={m.id} className={state[m.id] ? "act on" : "act"} aria-pressed={state[m.id]} onClick={() => void toggle(m.id)}>
            <m.icon size={20} aria-hidden="true" fill={state[m.id] ? "currentColor" : "none"} />
            <span>{t(m.label)}</span>
          </button>
        ))}
        <button className="act" onClick={() => void share()}>
          <Share2 size={20} aria-hidden="true" />
          <span>{t("recipes.share")}</span>
        </button>
      </div>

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
                <span className="grow">{content.ingredients[i.key] ?? i.key}</span>
                <span className="tag">{amount(i)}</span>
              </summary>
              {i.source === "none" ? null : (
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
      <p className="small">{t("recipes.perIngredient")}</p>

      <h3>{t("recipes.steps")}</h3>
      <ol className="steps">
        {text.steps.map((s, i) => (
          <li key={i}>{formatTemps(locale, s)}</li>
        ))}
      </ol>

      <div className="row">
        <button className="btn" disabled={busy} onClick={() => void addToShopping()}>
          <ShoppingCart size={20} aria-hidden="true" /> {t("recipes.shopping.add")}
        </button>
      </div>
      {note && (
        <p className="info" role="status">
          {note}{" "}
          <button className="link" onClick={onOpenShopping}>
            {t("recipes.shopping.open")}
          </button>
        </p>
      )}
      {!note && (
        <button className="link" onClick={onOpenShopping}>
          {t("recipes.shopping.open")}
        </button>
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

      <h3>{t("plate.allergens")}</h3>
      {allergensFound.length ? (
        <div className="chips">
          {allergensFound.map((a) => (
            <span key={a} className="chip static">
              {t(`allergen.${a}`)}
            </span>
          ))}
        </div>
      ) : (
        <p className="small">{t("recipes.noAllergens")}</p>
      )}

      <RelatedHazards slugs={view.hazards} />

      <p className="info">{t("recipes.notDoctor")}</p>
    </section>
  );
}
