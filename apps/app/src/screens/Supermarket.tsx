/**
 * Módulo 4: supermercado. Quatro separadores:
 * - Frescos: foto → nutrientes da tabela oficial; comparar dois lado a lado.
 * - Embalados: código de barras/QR (lido no telemóvel) ou foto do rótulo; validade; aditivos.
 * - Interesses: produtos que a pessoa viu (nome, foto, preço, supermercado).
 * - Compras: lista para não esquecer (texto livre ou dos interesses).
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { formatNumber, formatPrice, type MessageKey } from "@nutaveo/i18n";
import {
  PRODUCT_LIMITS,
  compareNutrients,
  expiryStatus,
  isAllergen,
  markets,
  type AdditiveFunction,
  type BillingState,
  type Country,
  type ExpiryKind,
  type FoodCompositionEntry,
  type InterestItem,
  type NutrientKey,
  type Nutrients,
  type ProductAdvice,
  type ProductReadingSummary,
  type ProductReadingView,
  type ShoppingItem,
  type Supermarket as SupermarketT,
  type TrafficKey,
} from "@nutaveo/domain";
import {
  Barcode,
  Camera,
  CalendarClock,
  ChevronRight,
  ArrowLeft,
  CircleCheck,
  FlaskConical,
  Heart,
  ImageUp,
  Info,
  ListPlus,
  Plus,
  Scale,
  ShoppingBasket,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { ApiError, api, apiImage, apiUpload } from "../api";
import { useLocale, useT } from "../i18n";
import { ProductHazards } from "../hazards/RelatedHazards";
import { useOpenAdditive, useOpenFood } from "../nav";
import { readCode, shrink } from "../photo";
import { DiabetesWarning } from "../diabetes/DiabetesWarning";

type Tab = "fresh" | "packaged" | "interests" | "shopping";
type Props = { billing: BillingState | null; country: Country | null; initialTab?: Tab; onRead: () => void; onSubscribe: () => void; onClose?: (() => void) | null };

function errorKey(e: unknown): MessageKey {
  if (!(e instanceof ApiError)) return "shop.error.generic";
  switch (e.code) {
    case "demo_exhausted":
      return "shop.error.demo";
    case "daily_limit":
      return "shop.error.daily";
    case "not_food":
      return "shop.error.notFood";
    case "no_nutrition_table":
      return "shop.error.noTable";
    case "vision_unavailable":
      return "shop.error.unavailable";
    case "photo_too_large":
      return "plate.error.tooLarge";
    case "invalid_photo":
      return "plate.error.invalid";
    case "qr_without_barcode":
      return "shop.error.qrNoBarcode";
    case "invalid_barcode":
      return "shop.error.invalidBarcode";
    case "no_date":
      return "shop.error.noDate";
    case "list_limit":
      return "shop.error.listLimit";
    case "catalog_error":
      return "shop.error.catalog";
    default:
      return "shop.error.generic";
  }
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function Supermarket({ billing, country, initialTab, onRead, onSubscribe, onClose }: Props) {
  const t = useT();
  const [tab, setTab] = useState<Tab>(initialTab ?? "fresh");
  const [draft, setDraft] = useState<{ name: string; readingId: string } | null>(null);
  const demo = billing && !billing.subscription.active ? billing.demo.product : null;
  const blocked = billing ? !billing.canRead.product : false;

  const saveToInterests = (r: ProductReadingView) => {
    setDraft({ name: r.brand ? `${r.name} (${r.brand})` : r.name, readingId: r.id });
    setTab("interests");
    window.scrollTo({ top: 0 });
  };

  const tabs: { id: Tab; label: MessageKey }[] = [
    { id: "fresh", label: "shop.tab.fresh" },
    { id: "packaged", label: "shop.tab.packaged" },
    { id: "interests", label: "shop.tab.interests" },
    { id: "shopping", label: "shop.tab.shopping" },
  ];

  return (
    <section className="panel">
      {onClose && (
        <button className="link back" onClick={onClose}>
          <ArrowLeft size={16} aria-hidden="true" /> {t("common.back")}
        </button>
      )}
      <h2>{t("module.supermarket")}</h2>
      <nav className="seg" aria-label={t("module.supermarket")}>
        {tabs.map((x) => (
          <button key={x.id} className={tab === x.id ? "on" : undefined} aria-pressed={tab === x.id} onClick={() => setTab(x.id)}>
            {t(x.label)}
          </button>
        ))}
      </nav>
      {(tab === "fresh" || tab === "packaged") && demo && (
        <p className="small">{t("shop.left", { left: Math.max(0, demo.limit - demo.used), limit: demo.limit })}</p>
      )}
      {(tab === "fresh" || tab === "packaged") && blocked ? (
        <div className="demo">
          <p className="muted">{t("shop.error.demo")}</p>
          <button className="btn secondary" onClick={onSubscribe}>
            {t("billing.subscribe")}
          </button>
        </div>
      ) : tab === "fresh" ? (
        <FreshTab onRead={onRead} onSubscribe={onSubscribe} onSave={saveToInterests} />
      ) : tab === "packaged" ? (
        <PackagedTab onRead={onRead} onSubscribe={onSubscribe} onSave={saveToInterests} />
      ) : tab === "interests" ? (
        <InterestsTab country={country} draft={draft} onDraftUsed={() => setDraft(null)} />
      ) : (
        <ShoppingTab />
      )}
    </section>
  );
}

// ---------- Fotografar ----------

function usePhotoPicker(onFile: (f: File) => void) {
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const handle = (input: HTMLInputElement | null) => {
    const f = input?.files?.[0];
    if (input) input.value = "";
    if (f) onFile(f);
  };
  const inputs = (
    <>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => handle(e.currentTarget)} />
      <input ref={gallery} type="file" accept="image/*" hidden onChange={(e) => handle(e.currentTarget)} />
    </>
  );
  return { inputs, takePhoto: () => camera.current?.click(), fromGallery: () => gallery.current?.click() };
}

function Busy({ preview, label }: { preview: string | null; label: MessageKey }) {
  const t = useT();
  return (
    <div className="plate-busy" role="status" aria-live="polite">
      {preview && <img src={preview} alt="" className="plate-photo" />}
      <strong>{t(label)}</strong>
      <span className="small">{t("plate.readingHelp")}</span>
    </div>
  );
}

function ErrorBox({ error, onSubscribe }: { error: MessageKey | null; onSubscribe: () => void }) {
  const t = useT();
  if (!error) return null;
  return (
    <>
      <p className="error" role="alert">
        {t(error, { limit: PRODUCT_LIMITS.dailyForSubscribers })}
      </p>
      {error === "shop.error.demo" && (
        <button className="btn secondary" onClick={onSubscribe}>
          {t("billing.subscribe")}
        </button>
      )}
    </>
  );
}

// ---------- Frescos ----------

type ReadProps = { onRead: () => void; onSubscribe: () => void; onSave: (r: ProductReadingView) => void };

function FreshTab({ onRead, onSubscribe, onSave }: ReadProps) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);
  const [first, setFirst] = useState<ProductReadingView | null>(null);
  const [second, setSecond] = useState<ProductReadingView | null>(null);
  const [comparing, setComparing] = useState(false);
  const [history, setHistory] = useState<ProductReadingSummary[] | null>(null);

  const loadHistory = () => api<ProductReadingSummary[]>("GET", "/me/products?kind=fresh").then(setHistory, () => setHistory([]));
  useEffect(() => {
    void loadHistory();
  }, []);

  const read = async (file: File) => {
    setError(null);
    setBusy(true);
    try {
      const blob = await shrink(file);
      setPreview(URL.createObjectURL(blob));
      const r = await apiUpload<ProductReadingView>("/me/products/fresh", blob);
      if (comparing && first) setSecond(r);
      else setFirst(r);
      setComparing(false);
      onRead();
      void loadHistory();
    } catch (e) {
      setError(errorKey(e));
    } finally {
      setBusy(false);
      setPreview(null);
    }
  };
  const picker = usePhotoPicker((f) => void read(f));

  const open = async (id: string) => {
    const r = await api<ProductReadingView>("GET", `/me/products/${id}`);
    if (comparing && first) {
      setSecond(r);
      setComparing(false);
    } else {
      setFirst(r);
      setSecond(null);
    }
    window.scrollTo({ top: 0 });
  };

  const reset = () => {
    setFirst(null);
    setSecond(null);
    setComparing(false);
  };

  const buttons = (
    <>
      <button className="btn" onClick={picker.takePhoto}>
        <Camera size={20} aria-hidden="true" /> {t("plate.takePhoto")}
      </button>
      <button className="btn secondary" onClick={picker.fromGallery}>
        <ImageUp size={18} aria-hidden="true" /> {t("plate.fromGallery")}
      </button>
    </>
  );

  let body: ReactNode;
  if (busy) body = <Busy preview={preview} label="shop.reading" />;
  else if (first && second)
    body = (
      <Compare
        a={first}
        b={second}
        onClose={() => setSecond(null)}
        onAnother={reset}
      />
    );
  else if (first && comparing)
    body = (
      <>
        <p className="info">{t("shop.compareNext", { name: first.name })}</p>
        {buttons}
        <button className="link" onClick={() => setComparing(false)}>
          {t("common.back")}
        </button>
      </>
    );
  else if (first)
    body = (
      <ProductResult
        reading={first}
        onChange={setFirst}
        onSave={onSave}
        onDeleted={() => {
          reset();
          void loadHistory();
        }}
        extra={
          <button className="btn" onClick={() => setComparing(true)}>
            <Scale size={20} aria-hidden="true" /> {t("shop.compare")}
          </button>
        }
        onAnother={reset}
      />
    );
  else
    body = (
      <>
        <p className="muted">{t("shop.fresh.intro")}</p>
        {buttons}
        <p className="small">{t("shop.fresh.tips")}</p>
      </>
    );

  return (
    <>
      {body}
      {picker.inputs}
      <ErrorBox error={error} onSubscribe={onSubscribe} />
      {!busy && !(first && !comparing) && !second && (
        <ReadingHistory items={history} title={comparing ? "shop.compareFromHistory" : "shop.history"} onOpen={(id) => void open(id)} />
      )}
    </>
  );
}

function Compare({ a, b, onClose, onAnother }: { a: ProductReadingView; b: ProductReadingView; onClose: () => void; onAnother: () => void }) {
  const t = useT();
  const locale = useLocale();
  const rows = compareNutrients(a.per100, b.per100);
  return (
    <>
      <h3>{t("shop.compareTitle")}</h3>
      <p className="small">{t("shop.per100")}</p>
      <table className="compare">
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">{t("shop.nutrient")}</span>
            </th>
            <th scope="col">{a.name}</th>
            <th scope="col">{b.name}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const unit = unitOf(r.key);
            const d = r.key === "energyKcal" ? 0 : 1;
            return (
              <tr key={r.key}>
                <th scope="row">{t(`nutrient.${r.key}`)}</th>
                <td className={r.more === "a" ? "more" : undefined}>
                  {formatNumber(locale, r.a, d)} {unit}
                </td>
                <td className={r.more === "b" ? "more" : undefined}>
                  {formatNumber(locale, r.b, d)} {unit}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="small">{t("shop.compareLegend")}</p>
      <p className="small">
        {a.name}: <SourceText r={a} /> · {b.name}: <SourceText r={b} />
      </p>
      <button className="btn" onClick={onAnother}>
        <Camera size={20} aria-hidden="true" /> {t("shop.newReading")}
      </button>
      <button className="link" onClick={onClose}>
        {t("common.back")}
      </button>
    </>
  );
}

// ---------- Embalados ----------

function PackagedTab({ onRead, onSubscribe, onSave }: ReadProps) {
  const t = useT();
  const [busy, setBusy] = useState<MessageKey | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);
  const [reading, setReading] = useState<ProductReadingView | null>(null);
  const [needLabel, setNeedLabel] = useState<{ barcode: string | null; reason: MessageKey } | null>(null);
  const [manual, setManual] = useState("");
  const [history, setHistory] = useState<ProductReadingSummary[] | null>(null);
  const mode = useRef<"code" | "label">("code");

  const loadHistory = () => api<ProductReadingSummary[]>("GET", "/me/products?kind=packaged").then(setHistory, () => setHistory([]));
  useEffect(() => {
    void loadHistory();
  }, []);

  const done = (r: ProductReadingView) => {
    setReading(r);
    setNeedLabel(null);
    onRead();
    void loadHistory();
  };

  const lookup = async (code: string) => {
    setError(null);
    setBusy("shop.lookingUp");
    try {
      done(await api<ProductReadingView>("POST", "/me/products/barcode", { code }));
    } catch (e) {
      if (e instanceof ApiError && (e.code === "barcode_not_found" || e.code === "barcode_no_nutrition" || e.code === "catalog_error")) {
        const barcode = (e.body as { barcode?: string } | null)?.barcode ?? null;
        setNeedLabel({ barcode, reason: e.code === "barcode_not_found" ? "shop.notFound" : e.code === "catalog_error" ? "shop.error.catalog" : "shop.noNutrition" });
      } else setError(errorKey(e));
    } finally {
      setBusy(null);
    }
  };

  const onFile = async (file: File) => {
    setError(null);
    if (mode.current === "code") {
      setBusy("shop.lookingUp");
      const code = await readCode(file).catch(() => null);
      setBusy(null);
      if (code) void lookup(code);
      else setError("shop.error.noCode");
      return;
    }
    setBusy("shop.readingLabel");
    try {
      const blob = await shrink(file);
      setPreview(URL.createObjectURL(blob));
      const q = needLabel?.barcode ? `?barcode=${encodeURIComponent(needLabel.barcode)}` : "";
      done(await apiUpload<ProductReadingView>(`/me/products/label${q}`, blob));
    } catch (e) {
      setError(errorKey(e));
    } finally {
      setBusy(null);
      setPreview(null);
    }
  };
  const picker = usePhotoPicker((f) => void onFile(f));
  const scan = () => {
    mode.current = "code";
    picker.takePhoto();
  };
  const label = (from: "camera" | "gallery") => {
    mode.current = "label";
    if (from === "camera") picker.takePhoto();
    else picker.fromGallery();
  };

  let body: ReactNode;
  if (busy) body = <Busy preview={preview} label={busy} />;
  else if (reading)
    body = (
      <ProductResult
        reading={reading}
        onChange={setReading}
        onSave={onSave}
        onDeleted={() => {
          setReading(null);
          void loadHistory();
        }}
        onAnother={() => setReading(null)}
      />
    );
  else
    body = (
      <>
        <p className="muted">{t("shop.packaged.intro")}</p>
        {needLabel && <p className="info">{t(needLabel.reason)}</p>}
        {needLabel ? (
          <>
            <button className="btn" onClick={() => label("camera")}>
              <Camera size={20} aria-hidden="true" /> {t("shop.labelPhoto")}
            </button>
            <button className="btn secondary" onClick={() => label("gallery")}>
              <ImageUp size={18} aria-hidden="true" /> {t("plate.fromGallery")}
            </button>
            <button className="link" onClick={() => setNeedLabel(null)}>
              {t("common.back")}
            </button>
          </>
        ) : (
          <>
            <button className="btn" onClick={scan}>
              <Barcode size={20} aria-hidden="true" /> {t("shop.scan")}
            </button>
            <button className="btn secondary" onClick={() => label("camera")}>
              <Camera size={18} aria-hidden="true" /> {t("shop.labelPhoto")}
            </button>
            <form
              className="row inline-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (manual.trim()) void lookup(manual.trim());
              }}
            >
              <label>
                <span className="small">{t("shop.typeCode")}</span>
                <input inputMode="numeric" autoComplete="off" value={manual} onChange={(e) => setManual(e.target.value)} placeholder="5601234567892" />
              </label>
              <button className="btn secondary" type="submit" disabled={!manual.trim()}>
                {t("shop.search")}
              </button>
            </form>
            <p className="small">{t("shop.packaged.tips")}</p>
          </>
        )}
      </>
    );

  return (
    <>
      {body}
      {picker.inputs}
      <ErrorBox error={error} onSubscribe={onSubscribe} />
      {!busy && !reading && !needLabel && (
        <ReadingHistory
          items={history}
          title="shop.history"
          onOpen={(id) => void api<ProductReadingView>("GET", `/me/products/${id}`).then((r) => (setReading(r), window.scrollTo({ top: 0 })))}
        />
      )}
    </>
  );
}

// ---------- Resultado de um produto ----------

const mainNutrients: { key: NutrientKey; sub?: boolean }[] = [
  { key: "energyKcal" },
  { key: "proteinG" },
  { key: "carbsG" },
  { key: "sugarsG", sub: true },
  { key: "fatG" },
  { key: "saturatedFatG", sub: true },
  { key: "fiberG" },
  { key: "saltG" },
];
const minerals: NutrientKey[] = ["calciumMg", "ironMg", "potassiumMg", "magnesiumMg"];
const unitOf = (k: NutrientKey) => (k === "energyKcal" ? "kcal" : k.endsWith("Mg") ? "mg" : "g");
const levelIcon = { attention: TriangleAlert, info: Info, good: CircleCheck } as const;
const trafficKeys: TrafficKey[] = ["fatG", "saturatedFatG", "sugarsG", "saltG"];

function SourceText({ r }: { r: ProductReadingView }) {
  const t = useT();
  return <>{t(`shop.source.${r.source}`)}</>;
}

type ResultProps = {
  reading: ProductReadingView;
  onChange: (r: ProductReadingView) => void;
  onSave: (r: ProductReadingView) => void;
  onDeleted: () => void;
  onAnother: () => void;
  extra?: ReactNode;
};

function ProductResult({ reading, onChange, onSave, onDeleted, onAnother, extra }: ResultProps) {
  const t = useT();
  const locale = useLocale();
  const [photo, setPhoto] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const openFood = useOpenFood();
  const n = (v: number, d = 1) => formatNumber(locale, v, d);

  useEffect(() => {
    if (!reading.hasPhoto) return;
    let url: string | null = null;
    void apiImage(`/me/products/${reading.id}/photo`).then((u) => setPhoto((url = u)));
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [reading.id, reading.hasPhoto]);

  const adviceText = (a: ProductAdvice) => {
    const p: Record<string, string | number> = { ...a.params };
    if (typeof p.allergen === "string" && isAllergen(p.allergen)) p.allergen = t(`allergen.${p.allergen}`);
    if (p.diet === "vegetarian" || p.diet === "vegan") p.diet = t(`diet.${p.diet}`);
    if (typeof p.grams === "number") p.grams = n(p.grams);
    if (typeof p.nutrients === "string") p.nutrients = p.nutrients.split(",").map((k) => t(`shop.light.${k as TrafficKey}`)).join(", ");
    if (a.code === "additive_diet") return t(p.maybe === "1" ? "shop.advice.additive_diet_maybe" : "shop.advice.additive_diet", p);
    return t(`shop.advice.${a.code}`, p);
  };

  return (
    <>
      <h3 className="product-title">
        {reading.name}
        {reading.brand && <span className="small"> · {reading.brand}</span>}
      </h3>
      {photo && <img src={photo} alt="" className="plate-photo" />}
      <p className="small">
        {t("shop.sourceLabel")}: <SourceText r={reading} />
        {reading.detail && reading.kind === "fresh" && <> ({reading.detail})</>}
        {reading.detail && reading.kind === "packaged" && <> · {reading.detail}</>}
        {reading.barcode && <> · {reading.barcode}</>}
      </p>
      {reading.foodCode && ["insa", "efsa", "taco", "cofid", "usda"].includes(reading.source) && (
        <button type="button" className="link" onClick={() => openFood(reading.source, reading.foodCode!)}>
          {t("dict.openFood")}
        </button>
      )}
      {reading.kind === "fresh" && (
        <button className="link" onClick={() => setChoosing(!choosing)}>
          {t("shop.notThis")}
        </button>
      )}
      {choosing && <FoodChooser reading={reading} onChosen={(r) => (onChange(r), setChoosing(false))} />}

      {reading.kind === "packaged" && <Expiry reading={reading} onChange={onChange} />}

      {reading.advice.length > 0 && (
        <>
          <h3>{t("plate.advice")}</h3>
          <ul className="advice">
            {reading.advice.map((a, i) => {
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
      {!reading.usedHealthData && <p className="small">{t("plate.healthHint")}</p>}
      <DiabetesWarning readingId={reading.id} kind="product" advice={reading.advice} />

      <h3>{t(reading.isDrink ? "shop.per100ml" : "shop.per100")}</h3>
      <ul className="lights" aria-label={t("shop.lightsTitle")}>
        {trafficKeys.map((k) => (
          <li key={k} className={`light-${reading.lights[k]}`}>
            <span className="label">{t(`shop.light.${k}`)}</span>
            <span>{t(`shop.level.${reading.lights[k]}`)}</span>
          </li>
        ))}
      </ul>
      <NutrientList values={reading.per100} />
      {reading.nutriScore && <p className="small">{t("shop.nutriScore", { grade: reading.nutriScore.toUpperCase() })}</p>}

      {reading.additives.length > 0 && <Additives reading={reading} />}
      <ProductHazards name={reading.name} additiveCodes={reading.additives.map((a) => a.code)} hasExpiry={reading.expiry !== null} />

      {reading.allergens.length > 0 && (
        <>
          <h3>{t("plate.allergens")}</h3>
          <div className="chips">
            {reading.allergens.map((a) => (
              <span key={a} className="chip">
                {t(`allergen.${a}`)}
              </span>
            ))}
          </div>
        </>
      )}
      {reading.ingredients && (
        <details className="ingredients">
          <summary>{t("shop.ingredients")}</summary>
          <p>{reading.ingredients}</p>
        </details>
      )}

      <p className="info">{t(reading.source === "estimate" ? "shop.estimateNote" : reading.source === "label" ? "shop.labelNote" : reading.source === "off" ? "shop.offNote" : "shop.tableNote")}</p>
      {reading.source === "off" && <p className="small">{t("shop.offCredit")}</p>}
      {(reading.source === "taco" || reading.source === "efsa") && <p className="small">{t("shop.gapNote")}</p>}

      {extra}
      <button className="btn secondary" onClick={() => onSave(reading)}>
        <Heart size={18} aria-hidden="true" /> {t("shop.saveInterest")}
      </button>
      <button className="btn secondary" onClick={onAnother}>
        {t("shop.newReading")}
      </button>
      <button
        className="link"
        onClick={async () => {
          await api("DELETE", `/me/products/${reading.id}`);
          onDeleted();
        }}
      >
        <Trash2 size={14} aria-hidden="true" /> {t("plate.delete")}
      </button>
    </>
  );
}

function NutrientList({ values }: { values: Nutrients }) {
  const t = useT();
  const locale = useLocale();
  return (
    <>
      <dl className="nutrients">
        {mainNutrients.map(({ key, sub }) => (
          <div key={key} className={sub ? "sub" : undefined}>
            <dt>{t(`nutrient.${key}`)}</dt>
            <dd>
              {formatNumber(locale, values[key], key === "energyKcal" ? 0 : 1)} {unitOf(key)}
            </dd>
          </div>
        ))}
      </dl>
      {minerals.some((k) => values[k] > 0) && (
        <dl className="nutrients">
          {minerals.map((key) => (
            <div key={key}>
              <dt>{t(`nutrient.${key}`)}</dt>
              <dd>{formatNumber(locale, values[key], values[key] < 10 ? 1 : 0)} mg</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}

function FoodChooser({ reading, onChosen }: { reading: ProductReadingView; onChosen: (r: ProductReadingView) => void }) {
  const t = useT();
  const [q, setQ] = useState("");
  const [items, setItems] = useState<FoodCompositionEntry[] | null>(null);
  const search = (query: string) =>
    api<FoodCompositionEntry[]>("GET", `/me/products/foods?${query ? `q=${encodeURIComponent(query)}` : `id=${reading.id}`}`).then(setItems, () => setItems([]));
  useEffect(() => {
    void search("");
  }, [reading.id]);
  return (
    <div className="chooser">
      <form
        className="row inline-form"
        onSubmit={(e) => {
          e.preventDefault();
          void search(q.trim());
        }}
      >
        <label>
          <span className="small">{t("shop.searchFood")}</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <button className="btn secondary" type="submit">
          {t("shop.search")}
        </button>
      </form>
      {items && items.length === 0 && <p className="small">{t("shop.noFoods")}</p>}
      <ul className="plate-list">
        {items?.map((f) => (
          <li key={`${f.source}-${f.code}`}>
            <button
              onClick={async () => onChosen(await api<ProductReadingView>("PATCH", `/me/products/${reading.id}`, { food: { source: f.source, code: f.code } }))}
            >
              <span className="label">{f.name}</span>
              <span className="small">
                {t(`shop.source.${f.source}`)} · {Math.round(f.per100g.energyKcal ?? 0)} kcal
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Additives({ reading }: { reading: ProductReadingView }) {
  const t = useT();
  const openAdditive = useOpenAdditive();
  const fn = (f: AdditiveFunction) => t(`additive.function.${f}`);
  return (
    <>
      <h3>
        <FlaskConical size={18} aria-hidden="true" /> {t("shop.additives")}
      </h3>
      <ul className="additives">
        {reading.additives.map((a) => (
          <li key={a.code} className={a.personal || a.bannedEU ? "attention" : a.caution ? "caution" : undefined}>
            <div>
              <strong>{a.code}</strong> {a.name ?? t("shop.additiveUnknown")}
              {a.functions.length > 0 && <span className="small"> · {a.functions.map(fn).join(", ")}</span>}
            </div>
            {a.bannedEU && <span className="small">{t("shop.additiveBanned")}</span>}
            {a.whoShouldAvoid && <span className="small">{t("shop.additiveWho", { who: a.whoShouldAvoid })}</span>}
            {a.personal && <span className="small strong">{t("shop.additivePersonal")}</span>}
            {a.name !== null && (
              <button type="button" className="link" onClick={() => openAdditive(a.code)}>
                {t("additives.openSheet")} <ChevronRight size={14} aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className="small">{t("shop.additivesNote")}</p>
    </>
  );
}

function Expiry({ reading, onChange }: { reading: ProductReadingView; onChange: (r: ProductReadingView) => void }) {
  const t = useT();
  const locale = useLocale();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState(reading.expiry?.date ?? "");
  const [kind, setKind] = useState<ExpiryKind>(reading.expiry?.kind ?? "best_before");
  useEffect(() => {
    setDate(reading.expiry?.date ?? "");
    setKind(reading.expiry?.kind ?? "best_before");
  }, [reading.expiry]);

  const picker = usePhotoPicker(async (file) => {
    setBusy(true);
    setError(null);
    try {
      const blob = await shrink(file, 1200);
      onChange(await apiUpload<ProductReadingView>(`/me/products/${reading.id}/expiry?today=${today()}`, blob));
      setEditing(false);
    } catch (e) {
      setError(errorKey(e));
      setEditing(true);
    } finally {
      setBusy(false);
    }
  });

  const save = async () => {
    onChange(await api<ProductReadingView>("PATCH", `/me/products/${reading.id}`, { expiry: date ? { date, kind } : null }));
    setEditing(false);
  };

  const status = reading.expiry ? expiryStatus(reading.expiry.date, today()) : null;
  const when = reading.expiry ? new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${reading.expiry.date}T00:00:00Z`)) : "";
  const stateKey: MessageKey | null = !status
    ? null
    : status.state === "expired"
      ? reading.expiry!.kind === "use_by"
        ? "shop.expiry.expiredUseBy"
        : "shop.expiry.expiredBestBefore"
      : status.state === "today"
        ? "shop.expiry.today"
        : "shop.expiry.daysLeft";

  return (
    <div className={`expiry expiry-${status?.state ?? "none"}`}>
      <div className="expiry-head">
        <CalendarClock size={20} aria-hidden="true" />
        <strong>{t("shop.expiry.title")}</strong>
      </div>
      {busy ? (
        <p className="small" role="status">
          {t("shop.expiry.reading")}
        </p>
      ) : reading.expiry && !editing ? (
        <>
          <p className="muted">
            {t(`shop.expiry.kind.${reading.expiry.kind}`)}: <strong>{when}</strong>
          </p>
          {stateKey && <p className="expiry-state">{t(stateKey, { days: status!.daysLeft })}</p>}
          <p className="small">{t(`shop.expiry.explain.${reading.expiry.kind}`)}</p>
          <button className="link" onClick={() => setEditing(true)}>
            {t("shop.expiry.fix")}
          </button>
        </>
      ) : (
        <>
          {!editing && (
            <>
              <p className="small">{t("shop.expiry.ask")}</p>
              <button className="btn secondary" onClick={picker.takePhoto}>
                <Camera size={18} aria-hidden="true" /> {t("shop.expiry.photo")}
              </button>
              <button className="link" onClick={() => setEditing(true)}>
                {t("shop.expiry.manual")}
              </button>
            </>
          )}
          {editing && (
            <div className="form">
              <label>
                {t("shop.expiry.date")}
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </label>
              <label>
                {t("shop.expiry.kindLabel")}
                <select value={kind} onChange={(e) => setKind(e.target.value as ExpiryKind)}>
                  <option value="best_before">{t("shop.expiry.kind.best_before")}</option>
                  <option value="use_by">{t("shop.expiry.kind.use_by")}</option>
                </select>
              </label>
              <div className="row">
                <button className="btn secondary" onClick={() => void save()}>
                  {t("common.save")}
                </button>
                <button className="btn secondary" onClick={picker.takePhoto}>
                  <Camera size={18} aria-hidden="true" /> {t("shop.expiry.photo")}
                </button>
              </div>
            </div>
          )}
        </>
      )}
      {error && <p className="error">{t(error)}</p>}
      {picker.inputs}
    </div>
  );
}

function ReadingHistory({ items, title, onOpen }: { items: ProductReadingSummary[] | null; title: MessageKey; onOpen: (id: string) => void }) {
  const t = useT();
  const locale = useLocale();
  if (!items || items.length === 0) return null;
  const when = (iso: string) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
  return (
    <>
      <h3>{t(title)}</h3>
      <ul className="plate-list">
        {items.map((r) => (
          <li key={r.id}>
            <button onClick={() => onOpen(r.id)}>
              <span className="label">
                {r.name}
                {r.brand && <span className="small"> · {r.brand}</span>}
              </span>
              <span className="small">
                {when(r.createdAt)} · {formatNumber(locale, r.energyKcal, 0)} kcal / 100 g
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

// ---------- Interesses ----------

/** "7,49" ou "7.49" → 749 cêntimos. */
const toMinor = (s: string): number | null => {
  const v = Number(s.replace(/\s/g, "").replace(",", "."));
  return s.trim() === "" || !Number.isFinite(v) || v < 0 ? null : Math.round(v * 100);
};

function Thumb({ item }: { item: InterestItem }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!item.hasPhoto) return setSrc(null);
    let url: string | null = null;
    void apiImage(`/me/interests/${item.id}/photo`).then((u) => setSrc((url = u)));
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [item.id, item.hasPhoto]);
  return src ? <img src={src} alt="" className="thumb" /> : <span className="thumb empty" aria-hidden="true"><ShoppingBasket size={20} /></span>;
}

const NEW_SUPERMARKET = "__new__";

function InterestsTab({ country, draft, onDraftUsed }: { country: Country | null; draft: { name: string; readingId: string } | null; onDraftUsed: () => void }) {
  const t = useT();
  const locale = useLocale();
  const currency = markets[country ?? "PT"].currency;
  const [items, setItems] = useState<InterestItem[] | null>(null);
  const [sups, setSups] = useState<SupermarketT[]>([]);
  const [name, setName] = useState(draft?.name ?? "");
  const [price, setPrice] = useState("");
  const [sup, setSup] = useState("");
  const [newSup, setNewSup] = useState("");
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [readingId, setReadingId] = useState<string | null>(draft?.readingId ?? null);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState<MessageKey | null>(null);
  const [notice, setNotice] = useState<MessageKey | null>(null);
  const picker = usePhotoPicker(async (f) => setPhoto(await shrink(f, 1000)));

  const load = async () => {
    const [i, s] = await Promise.all([api<InterestItem[]>("GET", "/me/interests"), api<SupermarketT[]>("GET", "/me/supermarkets")]);
    setItems(i);
    setSups(s);
  };
  useEffect(() => {
    void load().catch(() => setItems([]));
  }, []);
  useEffect(() => {
    if (draft) {
      setName(draft.name);
      setReadingId(draft.readingId);
      onDraftUsed();
    }
  }, [draft, onDraftUsed]);

  const add = async () => {
    setError(null);
    setNotice(null);
    try {
      const body: Record<string, unknown> = { name, priceMinor: toMinor(price) };
      if (sup === NEW_SUPERMARKET && newSup.trim()) body.supermarketName = newSup.trim();
      else if (sup && sup !== NEW_SUPERMARKET) body.supermarketId = sup;
      if (readingId) body.readingId = readingId;
      const item = await api<InterestItem>("POST", "/me/interests", body);
      if (photo) await apiUpload(`/me/interests/${item.id}/photo`, photo, "PUT");
      setName("");
      setPrice("");
      setNewSup("");
      setSup(item.supermarket?.id ?? "");
      setPhoto(null);
      setReadingId(null);
      await load();
    } catch (e) {
      setError(errorKey(e));
    }
  };

  const toShopping = async (item: InterestItem) => {
    try {
      await api("POST", "/me/shopping", { interestId: item.id });
      setNotice("shop.addedToList");
    } catch (e) {
      setError(errorKey(e));
    }
  };

  const shown = (items ?? []).filter((i) => !filter || i.supermarket?.id === filter);

  return (
    <>
      <p className="muted">{t("shop.interests.intro")}</p>
      <form
        className="form box"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <label>
          {t("shop.interests.name")}
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
        </label>
        <div className="row">
          <label>
            {t("shop.interests.price", { currency })}
            <input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder={formatNumber(locale, 7.49, 2)} />
          </label>
          <label>
            {t("shop.interests.supermarket")}
            <select value={sup} onChange={(e) => setSup(e.target.value)}>
              <option value="">{t("shop.interests.noSupermarket")}</option>
              {sups.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
              <option value={NEW_SUPERMARKET}>{t("shop.interests.newSupermarket")}</option>
            </select>
          </label>
        </div>
        {sup === NEW_SUPERMARKET && (
          <label>
            {t("shop.interests.newSupermarketName")}
            <input value={newSup} onChange={(e) => setNewSup(e.target.value)} maxLength={60} required autoFocus />
          </label>
        )}
        <div className="row">
          <button type="button" className="btn secondary" onClick={picker.takePhoto}>
            <Camera size={18} aria-hidden="true" /> {photo ? t("shop.interests.photoReady") : readingId ? t("shop.interests.photoFromReading") : t("shop.interests.photo")}
          </button>
        </div>
        <button className="btn" type="submit" disabled={!name.trim() || (sup === NEW_SUPERMARKET && !newSup.trim())}>
          <Plus size={20} aria-hidden="true" /> {t("shop.interests.add")}
        </button>
        {picker.inputs}
      </form>
      {error && <p className="error">{t(error)}</p>}
      {notice && <p className="info">{t(notice)}</p>}

      <h3>{t("shop.tab.interests")}</h3>
      {sups.length > 1 && (
        <label className="filter">
          <span className="small">{t("shop.interests.filter")}</span>
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">{t("shop.interests.all")}</option>
            {sups.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {items && items.length === 0 && <p className="muted">{t("shop.interests.empty")}</p>}
      <ul className="items">
        {shown.map((i) => (
          <li key={i.id}>
            <Thumb item={i} />
            <div className="item-text">
              <span className="label">{i.name}</span>
              <span className="small">
                {[i.priceMinor != null && i.currency ? formatPrice(locale, i.priceMinor, i.currency) : null, i.supermarket?.name].filter(Boolean).join(" · ")}
              </span>
            </div>
            <button className="icon-btn" aria-label={t("shop.interests.toList")} title={t("shop.interests.toList")} onClick={() => void toShopping(i)}>
              <ListPlus size={20} />
            </button>
            <button
              className="icon-btn"
              aria-label={t("shop.delete")}
              title={t("shop.delete")}
              onClick={async () => {
                await api("DELETE", `/me/interests/${i.id}`);
                await load();
              }}
            >
              <Trash2 size={18} />
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

// ---------- Lista de compras ----------

function ShoppingTab() {
  const t = useT();
  const locale = useLocale();
  const [items, setItems] = useState<ShoppingItem[] | null>(null);
  const [interests, setInterests] = useState<InterestItem[]>([]);
  const [text, setText] = useState("");
  const [pick, setPick] = useState("");
  const [error, setError] = useState<MessageKey | null>(null);

  const load = async () => {
    const [s, i] = await Promise.all([api<ShoppingItem[]>("GET", "/me/shopping"), api<InterestItem[]>("GET", "/me/interests")]);
    setItems(s);
    setInterests(i);
  };
  useEffect(() => {
    void load().catch(() => setItems([]));
  }, []);

  const add = async (body: { text: string } | { interestId: string }) => {
    setError(null);
    try {
      await api("POST", "/me/shopping", body);
      setText("");
      setPick("");
      await load();
    } catch (e) {
      setError(errorKey(e));
    }
  };

  const toggle = async (i: ShoppingItem) => {
    setItems((list) => list?.map((x) => (x.id === i.id ? { ...x, done: !x.done } : x)) ?? null);
    await api("PATCH", `/me/shopping/${i.id}`, { done: !i.done });
    await load();
  };

  const hasDone = items?.some((i) => i.done);

  return (
    <>
      <p className="muted">{t("shop.shopping.intro")}</p>
      <form
        className="row inline-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) void add({ text: text.trim() });
        }}
      >
        <label>
          <span className="sr-only">{t("shop.shopping.write")}</span>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={t("shop.shopping.write")} maxLength={120} />
        </label>
        <button className="btn secondary" type="submit" disabled={!text.trim()}>
          <Plus size={18} aria-hidden="true" /> {t("shop.shopping.add")}
        </button>
      </form>
      {interests.length > 0 && (
        <form
          className="row inline-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (pick) void add({ interestId: pick });
          }}
        >
          <label>
            <span className="sr-only">{t("shop.shopping.fromInterests")}</span>
            <select value={pick} onChange={(e) => setPick(e.target.value)}>
              <option value="">{t("shop.shopping.fromInterests")}</option>
              {interests.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                  {i.supermarket ? ` · ${i.supermarket.name}` : ""}
                </option>
              ))}
            </select>
          </label>
          <button className="btn secondary" type="submit" disabled={!pick}>
            <Plus size={18} aria-hidden="true" /> {t("shop.shopping.add")}
          </button>
        </form>
      )}
      {error && <p className="error">{t(error)}</p>}

      {items && items.length === 0 && <p className="muted">{t("shop.shopping.empty")}</p>}
      <ul className="items">
        {items?.map((i) => (
          <li key={i.id} className={i.done ? "done" : undefined}>
            <label className="radio grow">
              <input type="checkbox" checked={i.done} onChange={() => void toggle(i)} />
              <span className="item-text">
                <span className="label">{i.text}</span>
                {i.interest && (
                  <span className="small">
                    {[
                      i.interest.priceMinor != null && i.interest.currency ? formatPrice(locale, i.interest.priceMinor, i.interest.currency) : null,
                      i.interest.supermarket?.name,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                )}
              </span>
            </label>
            <button
              className="icon-btn"
              aria-label={t("shop.delete")}
              title={t("shop.delete")}
              onClick={async () => {
                await api("DELETE", `/me/shopping/${i.id}`);
                await load();
              }}
            >
              <Trash2 size={18} />
            </button>
          </li>
        ))}
      </ul>
      {hasDone && (
        <button
          className="link"
          onClick={async () => {
            await api("DELETE", "/me/shopping?done=true");
            await load();
          }}
        >
          {t("shop.shopping.clearDone")}
        </button>
      )}
    </>
  );
}
