/**
 * Módulo 6: dicionário de alimentos.
 *
 * Analogia: uma biblioteca de fotografias. À entrada há prateleiras (carne de vaca, salmão, ovos, fruta...),
 * cada uma com a sua fotografia; ao abrir uma prateleira vê-se a lista de alimentos das tabelas oficiais, e
 * cada alimento tem uma ficha com nutrientes, o que traz, como escolher e guardar e quem deve ter cuidado.
 * Só informa: nunca diz quanto comer nem substitui o médico.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ChevronRight, Heart, Scale, Search, X } from "lucide-react";
import {
  animalGroups, compareNutrients, detailNutrientKeys, foodSubjects, groupOfSubject, hazardsForSubject, nutrientHighlights, trafficLights,
  type Country, type FoodDetail, type FoodListItem, type FoodListResponse, type FoodSubject, type FoodsOverview, type NutrientKey, type Nutrients, type PartialNutrients, type TrafficKey,
} from "@nutaveo/domain";
import { formatNumber, type MessageKey } from "@nutaveo/i18n";
import { loadFoods, type FoodsContent } from "@nutaveo/i18n/foods";
import { api } from "../api";
import { RelatedHazards } from "../hazards/RelatedHazards";
import { useLocale, useT } from "../i18n";

type Props = {
  country: Country | null;
  /** Alimento a abrir logo (vem de uma leitura do supermercado). */
  initialFood: { source: string; code: string } | null;
  onClose: (() => void) | null;
};

type Page =
  | { kind: "home" }
  | { kind: "list"; subject: FoodSubject | null; favorites: boolean; query: string }
  | { kind: "detail"; source: string; code: string };

const unitOf = (k: NutrientKey) => (k === "energyKcal" ? "kcal" : k.endsWith("Mg") ? "mg" : "g");
const trafficKeys: TrafficKey[] = ["fatG", "saturatedFatG", "sugarsG", "saltG"];
const foodKey = (f: { source: string; code: string }) => `${f.source}:${f.code}`;

const animalSubjects = foodSubjects.filter((s) => animalGroups.includes(groupOfSubject[s]));
const plantSubjects = foodSubjects.filter((s) => !animalGroups.includes(groupOfSubject[s]));

function useFoodsContent(): FoodsContent | null {
  const locale = useLocale();
  const [state, setState] = useState<{ locale: string; content: FoodsContent } | null>(null);
  useEffect(() => {
    let alive = true;
    loadFoods(locale).then((content) => alive && setState({ locale, content }), () => undefined);
    return () => {
      alive = false;
    };
  }, [locale]);
  return state?.locale === locale ? state.content : null;
}

/** Favoritos da pessoa (um conjunto "tabela:código"), com o coração a funcionar já e a API a seguir. */
function useFavorites() {
  const [keys, setKeys] = useState<Set<string>>(new Set());
  useEffect(() => {
    api<{ items: FoodListItem[] }>("GET", "/me/foods/favorites").then(
      (r) => setKeys(new Set(r.items.map(foodKey))),
      () => undefined,
    );
  }, []);
  const toggle = useCallback(async (f: { source: string; code: string }) => {
    const k = foodKey(f);
    let had = false;
    setKeys((cur) => {
      had = cur.has(k);
      const next = new Set(cur);
      if (had) next.delete(k);
      else next.add(k);
      return next;
    });
    try {
      await api(had ? "DELETE" : "PUT", `/me/foods/favorites/${f.source}/${f.code}`);
    } catch {
      setKeys((cur) => {
        const next = new Set(cur);
        if (had) next.add(k);
        else next.delete(k);
        return next;
      });
    }
  }, []);
  return { keys, toggle };
}

export function Dictionary({ country: profileCountry, initialFood, onClose }: Props) {
  const country: Country = profileCountry ?? "PT";
  const t = useT();
  const content = useFoodsContent();
  const favorites = useFavorites();
  const [scopeAll, setScopeAll] = useState(false);
  const [stack, setStack] = useState<Page[]>(() => (initialFood ? [{ kind: "home" }, { kind: "detail", ...initialFood }] : [{ kind: "home" }]));
  const page = stack[stack.length - 1]!;
  const push = (p: Page) => setStack((s) => [...s, p]);
  const pop = () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));
  const scope = scopeAll ? "all" : "own";

  // Abre logo o alimento pedido por outro ecrã (uma vez).
  const consumed = useRef(initialFood === null);
  useEffect(() => {
    if (consumed.current || !initialFood) return;
    consumed.current = true;
    setStack([{ kind: "home" }, { kind: "detail", ...initialFood }]);
  }, [initialFood]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [page.kind, page.kind === "detail" ? page.code : page.kind === "list" ? page.subject : null]);

  const canLeave = stack.length === 1 && onClose !== null;
  const back = stack.length > 1 ? pop : (onClose ?? undefined);

  return (
    <div className="panel dict-screen">
      {(stack.length > 1 || canLeave) && (
        <button type="button" className="link back" onClick={back}>
          <ArrowLeft size={16} aria-hidden="true" /> {stack.length > 1 ? (page.kind === "detail" ? t("dict.back") : t("dict.backHome")) : t("common.back")}
        </button>
      )}
      {!content ? (
        <p className="muted">{t("common.loading")}</p>
      ) : page.kind === "home" ? (
        <Home
          content={content}
          country={country}
          scope={scope}
          scopeAll={scopeAll}
          onScope={setScopeAll}
          onSubject={(s) => push({ kind: "list", subject: s, favorites: false, query: "" })}
          onSearch={(q) => push({ kind: "list", subject: null, favorites: false, query: q })}
          onFavorites={() => push({ kind: "list", subject: null, favorites: true, query: "" })}
        />
      ) : page.kind === "list" ? (
        <List
          key={`${page.subject}:${page.favorites}:${page.query}:${scope}`}
          content={content}
          country={country}
          scope={scope}
          page={page}
          favorites={favorites}
          onOpen={(f) => push({ kind: "detail", source: f.source, code: f.code })}
        />
      ) : (
        <Detail key={`${page.source}:${page.code}`} content={content} country={country} scope={scope} source={page.source} code={page.code} favorites={favorites} />
      )}
      <p className="small">{t("dict.disclaimer")}</p>
    </div>
  );
}

// ---------- Fotografia ----------

export function FoodPhoto({ subject, className }: { subject: FoodSubject; className?: string }) {
  return <img className={className ?? "food-photo"} src={`/foods/${subject}.webp`} alt="" loading="lazy" width={800} height={600} />;
}

// ---------- Entrada: pesquisa + prateleiras ----------

type HomeProps = {
  content: FoodsContent;
  country: Country;
  scope: string;
  scopeAll: boolean;
  onScope: (v: boolean) => void;
  onSubject: (s: FoodSubject) => void;
  onSearch: (q: string) => void;
  onFavorites: () => void;
};

function Home({ content, country, scope, scopeAll, onScope, onSubject, onSearch, onFavorites }: HomeProps) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [overview, setOverview] = useState<FoodsOverview | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    api<FoodsOverview>("GET", `/foods/overview?country=${country}&scope=${scope}`).then(
      (o) => alive && setOverview(o),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [country, scope]);

  const shelf = (subjects: FoodSubject[]) => (
    <ul className="shelf-grid">
      {subjects
        .filter((s) => !overview || (overview.subjects[s] ?? 0) > 0)
        .map((s) => (
          <li key={s}>
            <button type="button" className="shelf" onClick={() => onSubject(s)}>
              <FoodPhoto subject={s} />
              <span className="shelf-name">{content.subjects[s]!.name}</span>
              {overview && <span className="shelf-count">{t("dict.foods", { n: overview.subjects[s] ?? 0 })}</span>}
            </button>
          </li>
        ))}
    </ul>
  );

  return (
    <>
      <h2>{t("dict.title")}</h2>
      <p className="muted">{t("dict.intro")}</p>
      <form
        className="searchbar"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (query.trim()) onSearch(query.trim());
        }}
      >
        <Search size={18} aria-hidden="true" />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("dict.search")} aria-label={t("dict.search.label")} maxLength={80} />
      </form>
      <label className="check">
        <input type="checkbox" checked={scopeAll} onChange={(e) => onScope(e.target.checked)} />
        <span>
          {t("dict.scope.all")}
          <span className="small block">{t("dict.scope.hint")}</span>
        </span>
      </label>
      <button type="button" className="btn secondary" onClick={onFavorites}>
        <Heart size={18} aria-hidden="true" /> {t("dict.favorites")}
      </button>
      {failed && <p className="error">{t("dict.loadError")}</p>}
      <h3>{t("dict.section.animal")}</h3>
      {shelf(animalSubjects)}
      <h3>{t("dict.section.plant")}</h3>
      {shelf(plantSubjects)}
      <p className="small">{t("dict.photoNote")}</p>
    </>
  );
}

// ---------- Lista ----------

type ListProps = {
  content: FoodsContent;
  country: Country;
  scope: string;
  page: Extract<Page, { kind: "list" }>;
  favorites: ReturnType<typeof useFavorites>;
  onOpen: (f: FoodListItem) => void;
};

function useDebounced<T>(value: T, ms = 250): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

function List({ content, country, scope, page, favorites, onOpen }: ListProps) {
  const t = useT();
  const locale = useLocale();
  const [query, setQuery] = useState(page.query);
  const q = useDebounced(query.trim());
  const [items, setItems] = useState<FoodListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const fetchPage = useCallback(
    async (offset: number) => {
      if (page.favorites) {
        const r = await api<{ items: FoodListItem[] }>("GET", "/me/foods/favorites");
        return { items: r.items, total: r.items.length, offset: 0 } satisfies FoodListResponse;
      }
      const params = new URLSearchParams({ country, scope, offset: String(offset) });
      if (page.subject) params.set("subject", page.subject);
      if (q) params.set("q", q);
      return api<FoodListResponse>("GET", `/foods?${params}`);
    },
    [country, scope, page.subject, page.favorites, q],
  );

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setFailed(false);
    fetchPage(0).then(
      (r) => {
        if (!alive) return;
        setItems(r.items);
        setTotal(r.total);
        setLoading(false);
      },
      () => alive && (setFailed(true), setLoading(false)),
    );
    return () => {
      alive = false;
    };
  }, [fetchPage]);

  const more = async () => {
    setLoading(true);
    try {
      const r = await fetchPage(items.length);
      setItems((cur) => [...cur, ...r.items]);
    } catch {
      setFailed(true);
    }
    setLoading(false);
  };

  const shown = page.favorites ? items.filter((i) => favorites.keys.has(foodKey(i))) : items;
  const title = page.favorites ? t("dict.favorites") : page.subject ? content.subjects[page.subject]!.name : t("dict.title");
  const about = page.subject ? content.subjects[page.subject]!.about : null;

  return (
    <>
      {page.subject && <FoodPhoto subject={page.subject} className="food-photo hero" />}
      <h2>{title}</h2>
      {about && <p className="muted">{about}</p>}
      {!page.favorites && (
        <div className="searchbar">
          <Search size={18} aria-hidden="true" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("dict.search")} aria-label={t("dict.search.label")} maxLength={80} />
        </div>
      )}
      {failed && <p className="error">{t("dict.loadError")}</p>}
      {!loading && !failed && <p className="small">{t("dict.count", { n: formatNumber(locale, page.favorites ? shown.length : total, 0) })}</p>}
      {!loading && shown.length === 0 && !failed && <p className="muted">{t(page.favorites ? "dict.favorites.empty" : "dict.empty")}</p>}
      <ul className="food-list">
        {shown.map((f) => (
          <li key={foodKey(f)}>
            <button type="button" className="food-row" onClick={() => onOpen(f)}>
              <FoodPhoto subject={f.subject} className="food-thumb" />
              <span className="grow">
                <strong>{f.name}</strong>
                <span className="small">
                  {f.energyKcal != null ? `${formatNumber(locale, f.energyKcal, 0)} kcal` : ""}
                  {f.proteinG != null ? ` · ${t("nutrient.proteinG")} ${formatNumber(locale, f.proteinG, 1)} g` : ""}
                </span>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      {loading && <p className="muted">{t("common.loading")}</p>}
      {!page.favorites && !loading && items.length < total && (
        <button type="button" className="btn secondary" onClick={more}>
          {t("dict.more")}
        </button>
      )}
    </>
  );
}

// ---------- Ficha ----------

const fill = (n: PartialNutrients): Nutrients => Object.fromEntries(detailNutrientKeys.map((k) => [k, n[k] ?? 0])) as Nutrients;

type DetailProps = {
  content: FoodsContent;
  country: Country;
  scope: string;
  source: string;
  code: string;
  favorites: ReturnType<typeof useFavorites>;
};

function Detail({ content, country, scope, source, code, favorites }: DetailProps) {
  const t = useT();
  const locale = useLocale();
  const [food, setFood] = useState<FoodDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [other, setOther] = useState<FoodDetail | null>(null);
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    let alive = true;
    api<FoodDetail>("GET", `/foods/${encodeURIComponent(source)}/${encodeURIComponent(code)}`).then(
      (f) => alive && setFood(f),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [source, code]);

  if (failed) return <p className="error">{t("dict.loadError")}</p>;
  if (!food) return <p className="muted">{t("common.loading")}</p>;

  const text = content.subjects[food.subject]!;
  const per = food.per100g;
  const highlights = nutrientHighlights(per);
  const lights = trafficLights(fill(per), food.group === "drinks");
  const isFav = favorites.keys.has(foodKey(food));
  const hazards = hazardsForSubject(food.subject);
  const num = (v: number | null, key: NutrientKey) => (v == null ? t("dict.noValue") : `${formatNumber(locale, v, key === "energyKcal" || (v >= 10 && key.endsWith("Mg")) ? 0 : 1)} ${unitOf(key)}`);

  return (
    <>
      <FoodPhoto subject={food.subject} className="food-photo hero" />
      <div className="food-head">
        <div className="grow">
          <span className="badge">{content.groups[food.group]!.name}</span>
          <h2>{food.name}</h2>
        </div>
        <button
          type="button"
          className={isFav ? "heart on" : "heart"}
          aria-pressed={isFav}
          aria-label={t(isFav ? "dict.favorite.remove" : "dict.favorite.add")}
          onClick={() => void favorites.toggle(food)}
        >
          <Heart size={22} aria-hidden="true" fill={isFav ? "currentColor" : "none"} />
        </button>
      </div>

      {highlights.length > 0 && (
        <>
          <h3>{t("dict.highlights")}</h3>
          <div className="chips">
            {highlights.map((h) => (
              <span key={h} className="badge st-safe">
                {t(`dict.highlight.${h}` as MessageKey)}
              </span>
            ))}
          </div>
          <p className="small">{t("dict.highlightsNote")}</p>
        </>
      )}

      <h3>{t("dict.section.nutrients")}</h3>
      <p className="small">{t("dict.perHundred")}</p>
      <ul className="lights" aria-label={t("shop.lightsTitle")}>
        {trafficKeys
          .filter((k) => per[k] != null)
          .map((k) => (
            <li key={k} className={`light-${lights[k]}`}>
              <span className="label">{t(`shop.light.${k}`)}</span>
              <span>{t(`shop.level.${lights[k]}`)}</span>
            </li>
          ))}
      </ul>
      <dl className="nutrients">
        {detailNutrientKeys.map((k) => (
          <div key={k} className={k === "sugarsG" || k === "saturatedFatG" ? "sub" : undefined}>
            <dt>{t(`nutrient.${k}`)}</dt>
            <dd>{num(per[k] ?? null, k)}</dd>
          </div>
        ))}
      </dl>

      <h3>{t("dict.section.about")}</h3>
      <p>{text.about}</p>
      <h3>{t("dict.section.choose")}</h3>
      <p>{text.choose}</p>
      <h3>{t("dict.section.care")}</h3>
      <p className="note">{text.care}</p>

      {hazards.length > 0 && <RelatedHazards slugs={hazards} />}

      <h3>{t("dict.section.compare")}</h3>
      {other ? (
        <Comparison a={food} b={other} onClear={() => setOther(null)} />
      ) : picking ? (
        <Picker
          country={country}
          scope={scope}
          exclude={foodKey(food)}
          onPick={async (f) => {
            try {
              setOther(await api<FoodDetail>("GET", `/foods/${f.source}/${encodeURIComponent(f.code)}`));
            } catch {
              setFailed(true);
            }
            setPicking(false);
          }}
          onCancel={() => setPicking(false)}
        />
      ) : (
        <>
          <p className="small">{t("dict.compare.hint")}</p>
          <button type="button" className="btn secondary" onClick={() => setPicking(true)}>
            <Scale size={18} aria-hidden="true" /> {t("dict.section.compare")}
          </button>
        </>
      )}

      <p className="small">
        {t("dict.source")}: {t(`shop.source.${food.source}` as MessageKey)}
      </p>
    </>
  );
}

function Picker({ country, scope, exclude, onPick, onCancel }: { country: Country; scope: string; exclude: string; onPick: (f: FoodListItem) => void; onCancel: () => void }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const q = useDebounced(query.trim());
  const [items, setItems] = useState<FoodListItem[]>([]);
  useEffect(() => {
    if (!q) {
      setItems([]);
      return;
    }
    let alive = true;
    api<FoodListResponse>("GET", `/foods?${new URLSearchParams({ country, scope, q, limit: "8" })}`).then(
      (r) => alive && setItems(r.items.filter((i) => foodKey(i) !== exclude)),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [q, country, scope, exclude]);
  return (
    <>
      <div className="searchbar">
        <Search size={18} aria-hidden="true" />
        <input type="search" autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("dict.search")} aria-label={t("dict.search.label")} maxLength={80} />
        <button type="button" className="icon-btn" onClick={onCancel} aria-label={t("common.back")}>
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <ul className="food-list">
        {items.map((f) => (
          <li key={foodKey(f)}>
            <button type="button" className="food-row" onClick={() => onPick(f)}>
              <FoodPhoto subject={f.subject} className="food-thumb" />
              <span className="grow">
                <strong>{f.name}</strong>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function Comparison({ a, b, onClear }: { a: FoodDetail; b: FoodDetail; onClear: () => void }) {
  const t = useT();
  const locale = useLocale();
  // Só compara o que as duas tabelas mediram.
  const rows = useMemo(() => compareNutrients(fill(a.per100g), fill(b.per100g)).filter((r) => a.per100g[r.key] != null && b.per100g[r.key] != null), [a, b]);
  return (
    <>
      <p className="small">{t("dict.perHundred")}</p>
      <table className="compare">
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">{t("dict.section.nutrients")}</span>
            </th>
            <th scope="col">{a.name}</th>
            <th scope="col">{b.name}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const d = r.key === "energyKcal" ? 0 : 1;
            return (
              <tr key={r.key}>
                <th scope="row">{t(`nutrient.${r.key}`)}</th>
                <td className={r.more === "a" ? "more" : undefined}>
                  {formatNumber(locale, r.a, d)} {unitOf(r.key)}
                </td>
                <td className={r.more === "b" ? "more" : undefined}>
                  {formatNumber(locale, r.b, d)} {unitOf(r.key)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="small">{t("dict.compare.legend")}</p>
      <button type="button" className="link" onClick={onClear}>
        {t("dict.compare.clear")}
      </button>
    </>
  );
}
