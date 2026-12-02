/**
 * Módulo 3: leitura de prato.
 * A app reduz a foto (máx. 1600 px, sem localização) e envia-a à API.
 * A API decide se pode ler (demo/assinatura), chama a IA e calcula os conselhos pelo perfil.
 */
import { useEffect, useRef, useState } from "react";
import { formatNumber, type MessageKey } from "@nutaveo/i18n";
import {
  PLATE_LIMITS,
  isAllergen,
  type Advice,
  type BillingState,
  type NutrientKey,
  type PlateReadingSummary,
  type PlateReadingView,
} from "@nutaveo/domain";
import { Camera, CircleCheck, ImageUp, Info, Pencil, Trash2, TriangleAlert } from "lucide-react";
import { ApiError, api, apiImage, apiUpload } from "../api";
import { useLocale, useT } from "../i18n";

const MAX_SIDE = 1600;

/** Reduz a foto e tira os metadados (incl. GPS): o canvas só guarda os píxeis. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob"))), "image/jpeg", 0.85));
}

function errorKey(e: unknown): MessageKey {
  if (!(e instanceof ApiError)) return "plate.error.vision";
  switch (e.code) {
    case "demo_exhausted":
      return "plate.error.demo";
    case "daily_limit":
      return "plate.error.daily";
    case "not_food":
      return "plate.error.notFood";
    case "vision_unavailable":
      return "plate.error.unavailable";
    case "photo_too_large":
      return "plate.error.tooLarge";
    case "invalid_photo":
      return "plate.error.invalid";
    default:
      return "plate.error.vision";
  }
}

type Props = { billing: BillingState | null; onRead: () => void; onSubscribe: () => void };

export function Plate({ billing, onRead, onSubscribe }: Props) {
  const t = useT();
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);
  const [reading, setReading] = useState<PlateReadingView | null>(null);
  const [history, setHistory] = useState<PlateReadingSummary[] | null>(null);

  const loadHistory = () => api<PlateReadingSummary[]>("GET", "/me/plates").then(setHistory, () => setHistory([]));
  useEffect(() => {
    void loadHistory();
  }, []);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setBusy(true);
    setReading(null);
    try {
      const blob = await shrink(file);
      setPreview(URL.createObjectURL(blob));
      const r = await apiUpload<PlateReadingView>("/me/plates", blob);
      setReading(r);
      onRead();
      void loadHistory();
    } catch (e) {
      setError(errorKey(e));
      setPreview(null);
    } finally {
      setBusy(false);
      if (camera.current) camera.current.value = "";
      if (gallery.current) gallery.current.value = "";
    }
  };

  const open = async (id: string) => {
    setError(null);
    setPreview(null);
    setReading(await api<PlateReadingView>("GET", `/me/plates/${id}`));
    window.scrollTo({ top: 0 });
  };

  if (reading) {
    return (
      <PlateResult
        reading={reading}
        localPhoto={preview}
        onChange={setReading}
        onDeleted={() => {
          setReading(null);
          setPreview(null);
          void loadHistory();
        }}
        onAnother={() => {
          setReading(null);
          setPreview(null);
        }}
      />
    );
  }

  const demo = billing && !billing.subscription.active ? billing.demo.plate : null;
  const blocked = billing ? !billing.canRead.plate : false;

  return (
    <section className="panel">
      <h2>{t("plate.title")}</h2>
      <p className="muted">{t("plate.intro")}</p>
      {demo && <p className="small">{t("plate.left", { left: Math.max(0, demo.limit - demo.used), limit: demo.limit })}</p>}

      {busy ? (
        <div className="plate-busy" role="status" aria-live="polite">
          {preview && <img src={preview} alt="" className="plate-photo" />}
          <strong>{t("plate.reading")}</strong>
          <span className="small">{t("plate.readingHelp")}</span>
        </div>
      ) : blocked ? (
        <div className="demo">
          <p className="muted">{t("plate.error.demo")}</p>
          <button className="btn secondary" onClick={onSubscribe}>
            {t("billing.subscribe")}
          </button>
        </div>
      ) : (
        <>
          <button className="btn" onClick={() => camera.current?.click()}>
            <Camera size={20} aria-hidden="true" /> {t("plate.takePhoto")}
          </button>
          <button className="btn secondary" onClick={() => gallery.current?.click()}>
            <ImageUp size={18} aria-hidden="true" /> {t("plate.fromGallery")}
          </button>
          <p className="small">{t("plate.tips")}</p>
        </>
      )}
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void pick(e.target.files?.[0])} />
      <input ref={gallery} type="file" accept="image/*" hidden onChange={(e) => void pick(e.target.files?.[0])} />

      {error && (
        <p className="error" role="alert">
          {t(error, { limit: PLATE_LIMITS.dailyForSubscribers })}
        </p>
      )}
      {error === "plate.error.demo" && (
        <button className="btn secondary" onClick={onSubscribe}>
          {t("billing.subscribe")}
        </button>
      )}

      <History items={history} onOpen={open} onCleared={() => setHistory([])} />
    </section>
  );
}

function History({ items, onOpen, onCleared }: { items: PlateReadingSummary[] | null; onOpen: (id: string) => void; onCleared: () => void }) {
  const t = useT();
  const locale = useLocale();
  if (!items) return null;
  const when = (iso: string) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
  return (
    <>
      <h3>{t("plate.history")}</h3>
      {items.length === 0 ? (
        <p className="muted">{t("plate.historyEmpty")}</p>
      ) : (
        <>
          <ul className="plate-list">
            {items.map((r) => (
              <li key={r.id}>
                <button onClick={() => onOpen(r.id)}>
                  <span className="label">{r.foods.join(", ")}</span>
                  <span className="small">
                    {when(r.createdAt)} · {formatNumber(locale, r.energyKcal, 0)} kcal
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <button
            className="link"
            onClick={async () => {
              if (!confirm(t("plate.deleteAllConfirm"))) return;
              await api("DELETE", "/me/plates");
              onCleared();
            }}
          >
            {t("plate.deleteAll")}
          </button>
        </>
      )}
    </>
  );
}

const mainNutrients: { key: NutrientKey; unit: "kcal" | "g"; sub?: boolean }[] = [
  { key: "energyKcal", unit: "kcal" },
  { key: "proteinG", unit: "g" },
  { key: "carbsG", unit: "g" },
  { key: "sugarsG", unit: "g", sub: true },
  { key: "fatG", unit: "g" },
  { key: "saturatedFatG", unit: "g", sub: true },
  { key: "fiberG", unit: "g" },
  { key: "saltG", unit: "g" },
];
const minerals: NutrientKey[] = ["calciumMg", "ironMg", "potassiumMg", "magnesiumMg"];
const levelIcon = { attention: TriangleAlert, info: Info, good: CircleCheck } as const;

type ResultProps = {
  reading: PlateReadingView;
  localPhoto: string | null;
  onChange: (r: PlateReadingView) => void;
  onDeleted: () => void;
  onAnother: () => void;
};

function PlateResult({ reading, localPhoto, onChange, onDeleted, onAnother }: ResultProps) {
  const t = useT();
  const locale = useLocale();
  const [photo, setPhoto] = useState<string | null>(localPhoto);
  const [editing, setEditing] = useState(false);
  const [grams, setGrams] = useState<string[]>(reading.foods.map((f) => String(f.grams)));
  const n = (v: number, d = 1) => formatNumber(locale, v, d);

  useEffect(() => {
    if (localPhoto || !reading.hasPhoto) return;
    let url: string | null = null;
    void apiImage(`/me/plates/${reading.id}/photo`).then((u) => setPhoto((url = u)));
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [reading.id, reading.hasPhoto, localPhoto]);

  useEffect(() => setGrams(reading.foods.map((f) => String(f.grams))), [reading]);

  const adviceText = (a: Advice) => {
    const p = { ...a.params };
    if (typeof p.allergen === "string" && isAllergen(p.allergen)) p.allergen = t(`allergen.${p.allergen}`);
    if (p.diet === "omnivore" || p.diet === "pescatarian" || p.diet === "vegetarian" || p.diet === "vegan") p.diet = t(`diet.${p.diet}`);
    if (typeof p.grams === "number") p.grams = n(p.grams);
    if (typeof p.carbs === "number") p.carbs = n(p.carbs);
    if (typeof p.fiber === "number") p.fiber = n(p.fiber);
    if (typeof p.kcal === "number") p.kcal = n(p.kcal, 0);
    return t(`advice.${a.code}`, p);
  };

  const allergensFound = [...new Set(reading.foods.flatMap((f) => f.allergens))];

  const save = async () => {
    const values = grams.map((g) => Math.max(0, Number(g.replace(",", ".")) || 0));
    onChange(await api<PlateReadingView>("PATCH", `/me/plates/${reading.id}`, { grams: values }));
    setEditing(false);
  };

  return (
    <section className="panel">
      <h2>{t("plate.foods")}</h2>
      {photo ? <img src={photo} alt="" className="plate-photo" /> : !reading.hasPhoto && <p className="small">{t("plate.photoGone")}</p>}

      <ul className="foods">
        {reading.foods.map((f, i) => (
          <li key={i}>
            <span className="label">{f.name}</span>
            {editing ? (
              <label className="grams">
                <span className="sr-only">{f.name}</span>
                <input
                  inputMode="decimal"
                  value={grams[i]}
                  onChange={(e) => setGrams(grams.map((g, j) => (j === i ? e.target.value : g)))}
                />
                g
              </label>
            ) : (
              <span className="tag">
                {n(f.grams, 0)} g · {n(f.nutrients.energyKcal, 0)} kcal
              </span>
            )}
          </li>
        ))}
      </ul>
      {editing ? (
        <>
          <p className="small">{t("plate.gramsHelp")}</p>
          <button className="btn secondary" onClick={() => void save()}>
            {t("plate.saveGrams")}
          </button>
        </>
      ) : (
        <button className="link" onClick={() => setEditing(true)}>
          <Pencil size={14} aria-hidden="true" /> {t("plate.editGrams")}
        </button>
      )}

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

      <h3>{t("plate.totals")}</h3>
      <dl className="nutrients">
        {mainNutrients.map(({ key, unit, sub }) => (
          <div key={key} className={sub ? "sub" : undefined}>
            <dt>{t(`nutrient.${key}`)}</dt>
            <dd>
              {n(reading.totals[key], unit === "kcal" ? 0 : 1)} {unit}
            </dd>
          </div>
        ))}
      </dl>
      <h3>{t("plate.minerals")}</h3>
      <dl className="nutrients">
        {minerals.map((key) => (
          <div key={key}>
            <dt>{t(`nutrient.${key}`)}</dt>
            <dd>{n(reading.totals[key], reading.totals[key] < 10 ? 1 : 0)} mg</dd>
          </div>
        ))}
      </dl>

      {allergensFound.length > 0 && (
        <>
          <h3>{t("plate.allergens")}</h3>
          <div className="chips">
            {allergensFound.map((a) => (
              <span key={a} className="chip">
                {t(`allergen.${a}`)}
              </span>
            ))}
          </div>
        </>
      )}

      <p className="info">{t("plate.estimate")}</p>

      <button className="btn" onClick={onAnother}>
        <Camera size={20} aria-hidden="true" /> {t("plate.another")}
      </button>
      <button
        className="link"
        onClick={async () => {
          await api("DELETE", `/me/plates/${reading.id}`);
          onDeleted();
        }}
      >
        <Trash2 size={14} aria-hidden="true" /> {t("plate.delete")}
      </button>
    </section>
  );
}
