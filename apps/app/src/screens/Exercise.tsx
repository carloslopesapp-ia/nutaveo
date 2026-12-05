/**
 * Módulo 9: exercício em casa.
 *
 * Analogia: um ficheiro de fichas de treino com um calendário pendurado na parede. Nas fichas a pessoa vê como
 * se faz cada exercício (imagem, vídeo, passos, séries e repetições para a sua idade). No calendário põe as fichas
 * nos dias e vai marcando o que fez, por semana ou por mês.
 * Só se sai de casa para caminhar e correr; o resto faz-se com o peso do corpo, cadeira, cabo de vassoura,
 * fita elástica ou bola de pilates. Informação para aprender: não substitui o médico nem um profissional.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity, ArrowLeft, Armchair, Check, ChevronLeft, ChevronRight, Dumbbell, Footprints, HeartPulse, Info, Plus, Repeat, Scale, Search, Star, Target,
  Trash2, Trees, PersonStanding, TriangleAlert, CalendarDays, CircleCheck, Circle,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { Locale, MessageKey } from "@nutaveo/i18n";
import {
  EXERCISE_LIMITS,
  addDays,
  ageGroups,
  exerciseKind,
  suggestedLoad,
  weekStart,
  type AgeGroup,
  type ExerciseSummary,
  type ExerciseTextFields,
  type ExercisesResponse,
  type PlanItem,
} from "@nutaveo/domain";
import { API_URL, ApiError, api } from "../api";
import { useLocale, useT } from "../i18n";

/** Ícones das 7 categorias de origem; uma categoria nova (criada no painel) usa o haltere. */
const catIcons: Record<string, LucideIcon> = {
  upper: Dumbbell, legs: Footprints, core: Target, cardio: HeartPulse, balance: Scale, stretch: PersonStanding, outdoor: Trees,
};
const catIcon = (c: string): LucideIcon => catIcons[c] ?? Dumbbell;

/** Nome do material no idioma da pessoa (vem da API; o material é gerido no painel admin). */
const equipName = (data: ExercisesResponse, slug: string) => data.equipment.find((q) => q.slug === slug)?.name ?? slug;

/** As palavras de cada exercício, por slug (vêm da API no idioma da pessoa; o conteúdo é gerido no painel admin). */
type ExercisesContent = { exercises: Record<string, ExerciseTextFields> };
const ageKey = (a: AgeGroup) => `exercise.age.${a}` as MessageKey;
const levelKey = (l: string) => `exercise.level.${l}` as MessageKey;

/** Sem acentos nem maiúsculas, para a pesquisa achar "bracos" em "Braços". */
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** AAAA-MM-DD no dia de hoje do aparelho da pessoa (não em UTC, para o "hoje" bater certo à noite). */
function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const dateLabel = (locale: Locale, date: string, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { ...opts, timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));

/** "3 séries de 10 repetições", "3 séries de 30 segundos", "30 minutos"... */
function useLoadText() {
  const t = useT();
  return (e: ExerciseSummary, age: AgeGroup): string => {
    const load = suggestedLoad(e, age);
    const kind = exerciseKind(e);
    if (kind === "duration") return t("exercise.load.duration", { n: load.minutes ?? 0 });
    const side = e.perSide ? "Side" : "";
    if (kind === "timed") return t(`exercise.load.timed${side}` as MessageKey, { sets: load.sets, n: load.seconds ?? 0 });
    return t(`exercise.load.reps${side}` as MessageKey, { sets: load.sets, n: load.reps ?? 0 });
  };
}

type Props = {
  /** Volta ao ecrã de onde veio (quando foi aberto a partir de outro módulo). */
  onClose?: (() => void) | null;
};

export function Exercise({ onClose }: Props) {
  const t = useT();
  const [data, setData] = useState<ExercisesResponse | null>(null);
  const [error, setError] = useState(false);
  const [tab, setTab] = useState<"library" | "plan">("library");
  const [open, setOpen] = useState<string | null>(null);
  /** Dia para onde o exercício escolhido vai (quando a pessoa carregou em "Adicionar exercício" no plano). */
  const [pickDate, setPickDate] = useState<string | null>(null);
  /** Sobe quando o plano muda, para o calendário voltar a pedir os dias. */
  const [planVersion, setPlanVersion] = useState(0);
  const [age, setAge] = useState<AgeGroup | null>(null);
  const locale = useLocale();

  useEffect(() => {
    api<ExercisesResponse>("GET", `/me/exercises?locale=${locale}`).then(
      (r) => {
        setData(r);
        setAge((a) => a ?? r.ageGroup);
      },
      () => setError(true),
    );
  }, [locale]);

  const content = useMemo<ExercisesContent | null>(() => (data ? { exercises: Object.fromEntries(data.exercises.map((e) => [e.slug, e.text])) } : null), [data]);

  const setFavorite = useCallback((slug: string, favorite: boolean) => {
    setData((d) => d && { ...d, exercises: d.exercises.map((e) => (e.slug === slug ? { ...e, favorite } : e)) });
  }, []);

  if (error) return <p className="error">{t("exercise.loadError")}</p>;
  if (!data || !content) return <p className="muted">{t("common.loading")}</p>;

  const current = open ? data.exercises.find((e) => e.slug === open) : null;
  // A idade para os números de referência: a escolhida, a do perfil ou uma faixa do meio.
  const loadAge: AgeGroup = age ?? data.ageGroup ?? "a30_49";

  if (current) {
    return (
      <ExerciseDetail
        exercise={current}
        content={content}
        categoryName={data.categories.find((c) => c.slug === current.category)?.name ?? ""}
        equipNames={Object.fromEntries(data.equipment.map((q) => [q.slug, q.name]))}
        age={loadAge}
        initialDate={pickDate ?? localToday()}
        onBack={() => setOpen(null)}
        onFavorite={setFavorite}
        onAdded={() => {
          setPlanVersion((v) => v + 1);
          if (pickDate) {
            setPickDate(null);
            setOpen(null);
            setTab("plan");
          }
        }}
      />
    );
  }

  return (
    <section className="panel exercise">
      {onClose && (
        <button type="button" className="link back" onClick={onClose}>
          <ArrowLeft size={16} aria-hidden="true" /> {t("common.back")}
        </button>
      )}
      <h2>{t("exercise.title")}</h2>
      <p className="muted">{t("exercise.intro")}</p>

      <nav className="seg two" aria-label={t("exercise.title")}>
        <button className={tab === "library" ? "on" : undefined} aria-pressed={tab === "library"} onClick={() => setTab("library")}>
          <Dumbbell size={16} aria-hidden="true" /> {t("exercise.tab.library")}
        </button>
        <button className={tab === "plan" ? "on" : undefined} aria-pressed={tab === "plan"} onClick={() => { setPickDate(null); setTab("plan"); }}>
          <CalendarDays size={16} aria-hidden="true" /> {t("exercise.tab.plan")}
        </button>
      </nav>

      {tab === "library" ? (
        <Library
          data={data}
          content={content}
          age={age}
          loadAge={loadAge}
          onAge={setAge}
          pickDate={pickDate}
          onCancelPick={() => { setPickDate(null); setTab("plan"); }}
          onOpen={setOpen}
          onFavorite={setFavorite}
        />
      ) : (
        <Plan
          key={locale}
          content={content}
          version={planVersion}
          onChanged={() => setPlanVersion((v) => v + 1)}
          onOpen={(slug) => { setPickDate(null); setTab("library"); setOpen(slug); }}
          onAdd={(date) => { setPickDate(date); setTab("library"); }}
        />
      )}

      <p className="disclaimer-note small">{t("exercise.disclaimer")}</p>
    </section>
  );
}

// ---------- Biblioteca ----------

type LibraryProps = {
  data: ExercisesResponse;
  content: ExercisesContent;
  age: AgeGroup | null;
  loadAge: AgeGroup;
  onAge: (a: AgeGroup | null) => void;
  pickDate: string | null;
  onCancelPick: () => void;
  onOpen: (slug: string) => void;
  onFavorite: (slug: string, favorite: boolean) => void;
};

function Library({ data, content, age, loadAge, onAge, pickDate, onCancelPick, onOpen, onFavorite }: LibraryProps) {
  const t = useT();
  const locale = useLocale();
  const loadText = useLoadText();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  const [equip, setEquip] = useState<string | null>(null);
  const [onlyFav, setOnlyFav] = useState(false);

  const shown = useMemo(() => {
    const needle = plain(q.trim());
    return data.exercises.filter((e) => {
      if (age && !e.ages.includes(age)) return false;
      if (cat && e.category !== cat) return false;
      if (equip && !e.equipment.includes(equip)) return false;
      if (onlyFav && !e.favorite) return false;
      if (needle && !plain(content.exercises[e.slug]?.title ?? "").includes(needle)) return false;
      return true;
    });
  }, [data.exercises, content, q, age, cat, equip, onlyFav]);

  const toggleFavorite = async (e: ExerciseSummary) => {
    onFavorite(e.slug, !e.favorite);
    try {
      await api("PUT", `/me/exercises/${e.slug}/favorite`, { favorite: !e.favorite });
    } catch {
      onFavorite(e.slug, e.favorite);
    }
  };

  return (
    <>
      {pickDate && (
        <p className="info pick-banner" role="status">
          {t("exercise.plan.pickingFor", { date: dateLabel(locale, pickDate, { weekday: "long", day: "numeric", month: "long" }) })}{" "}
          <button type="button" className="link" onClick={onCancelPick}>
            {t("exercise.plan.cancelPick")}
          </button>
        </p>
      )}
      <label className="search">
        <Search size={18} aria-hidden="true" />
        <span className="sr-only">{t("exercise.search")}</span>
        <input type="search" value={q} placeholder={t("exercise.search")} onChange={(e) => setQ(e.target.value)} />
      </label>

      <div className="chips" role="group" aria-label={t("exercise.filter.ageTitle")}>
        <button className={!age ? "chip on" : "chip"} aria-pressed={!age} onClick={() => onAge(null)}>
          {t("exercise.filter.all")}
        </button>
        {ageGroups.map((a) => (
          <button key={a} className={age === a ? "chip on" : "chip"} aria-pressed={age === a} onClick={() => onAge(age === a ? null : a)}>
            {t(ageKey(a))}
          </button>
        ))}
      </div>
      {data.ageGroup && age === data.ageGroup && <p className="small">{t("exercise.ageHint")}</p>}

      <div className="chips" role="group" aria-label={t("exercise.filter.catTitle")}>
        {data.categories.map(({ slug: c, name }) => {
          const Icon = catIcon(c);
          return (
            <button key={c} className={cat === c ? "chip on" : "chip"} aria-pressed={cat === c} onClick={() => setCat(cat === c ? null : c)}>
              <Icon size={14} aria-hidden="true" /> {name}
            </button>
          );
        })}
      </div>
      <div className="chips" role="group" aria-label={t("exercise.filter.equipTitle")}>
        {data.equipment.map(({ slug: q2, name }) => (
          <button key={q2} className={equip === q2 ? "chip on" : "chip"} aria-pressed={equip === q2} onClick={() => setEquip(equip === q2 ? null : q2)}>
            {name}
          </button>
        ))}
        <button className={onlyFav ? "chip on" : "chip"} aria-pressed={onlyFav} onClick={() => setOnlyFav(!onlyFav)}>
          <Star size={14} aria-hidden="true" /> {t("exercise.filter.favorites")}
        </button>
      </div>
      <p className="small">{t("exercise.count", { n: shown.length })}</p>

      {shown.length === 0 ? (
        <p className="muted">{t("exercise.empty")}</p>
      ) : (
        <ul className="recipe-list ex-list">
          {shown.map((e) => {
            const text = content.exercises[e.slug];
            return (
              <li key={e.slug} className="ex-row">
                <button type="button" onClick={() => onOpen(e.slug)}>
                  <ExerciseImage slug={e.slug} category={e.category} className="recipe-thumb" />
                  <span className="grow">
                    <span className="recipe-title">{text?.title ?? e.slug}</span>
                    <span className="small">{loadText(e, loadAge)}</span>
                    <span className="small">
                      {e.equipment.map((x) => equipName(data, x)).join(", ")} · {t(levelKey(e.level))}
                    </span>
                  </span>
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className={e.favorite ? "icon-btn on" : "icon-btn"}
                  aria-pressed={e.favorite}
                  aria-label={e.favorite ? t("exercise.unfavorite") : t("exercise.favorite")}
                  onClick={() => void toggleFavorite(e)}
                >
                  <Star size={20} aria-hidden="true" fill={e.favorite ? "currentColor" : "none"} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/** A imagem vem da API; sem imagem (ainda), mostra o ícone da categoria. */
function ExerciseImage({ slug, category, className }: { slug: string; category: string; className: string }) {
  const [failed, setFailed] = useState(false);
  const Icon = catIcon(category);
  if (failed) {
    return (
      <span className={`${className} placeholder`} aria-hidden="true">
        <Icon size={28} strokeWidth={2} />
      </span>
    );
  }
  return <img className={className} src={`${API_URL}/exercises/${slug}/image`} alt="" loading="lazy" onError={() => setFailed(true)} />;
}

/** Imagens 2 a 5 (opcionais): cada uma só aparece se existir. */
function ExtraImages({ slug }: { slug: string }) {
  const t = useT();
  const [gone, setGone] = useState<Set<number>>(new Set());
  const shown = [2, 3, 4, 5].filter((n) => !gone.has(n));
  if (shown.length === 0) return null;
  return (
    <div className="ex-gallery">
      {shown.map((n) => (
        <img
          key={n}
          src={`${API_URL}/exercises/${slug}/image${n}`}
          alt={t("exercise.photo", { n })}
          loading="lazy"
          onError={() => setGone((g) => new Set(g).add(n))}
        />
      ))}
    </div>
  );
}

// ---------- Ficha do exercício ----------

type DetailProps = {
  exercise: ExerciseSummary;
  content: ExercisesContent;
  /** Nome da categoria no idioma da pessoa. */
  categoryName: string;
  /** Nomes do material por código. */
  equipNames: Record<string, string>;
  age: AgeGroup;
  /** Dia que vem já escolhido na caixa de data. */
  initialDate: string;
  onBack: () => void;
  onFavorite: (slug: string, favorite: boolean) => void;
  onAdded: () => void;
};

function ExerciseDetail({ exercise: e, content, categoryName, equipNames, age, initialDate, onBack, onFavorite, onAdded }: DetailProps) {
  const t = useT();
  const loadText = useLoadText();
  const text = content.exercises[e.slug];
  const [date, setDate] = useState(initialDate);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [e.slug]);

  if (!text) return <p className="error">{t("exercise.loadError")}</p>;

  const toggleFavorite = async () => {
    onFavorite(e.slug, !e.favorite);
    try {
      await api("PUT", `/me/exercises/${e.slug}/favorite`, { favorite: !e.favorite });
    } catch {
      onFavorite(e.slug, e.favorite);
    }
  };

  const addToPlan = async () => {
    setBusy(true);
    setNote(null);
    try {
      const r = await api<{ added: number; skipped: number }>("POST", "/me/exercise-plan", { date, slugs: [e.slug] });
      setNote(r.added ? t("exercise.added") : t("exercise.alreadyIn"));
      onAdded();
    } catch (err) {
      setNote(err instanceof ApiError && err.code === "day_full" ? t("exercise.dayFull", { n: EXERCISE_LIMITS.maxPerDay }) : t("error.generic"));
    } finally {
      setBusy(false);
    }
  };

  const today = localToday();
  const Icon = catIcon(e.category);

  return (
    <section className="panel recipe exercise-detail">
      <button className="link back" onClick={onBack}>
        <ArrowLeft size={16} aria-hidden="true" /> {t("exercise.back")}
      </button>
      <ExerciseImage slug={e.slug} category={e.category} className="recipe-hero" />
      <ExtraImages slug={e.slug} />
      {!videoFailed && (
        <video
          className="ex-video"
          controls
          playsInline
          preload="metadata"
          src={`${API_URL}/exercises/${e.slug}/video`}
          aria-label={`${t("exercise.video")}: ${text.title}`}
          onError={() => setVideoFailed(true)}
        >
          {t("exercise.videoUnsupported")}
        </video>
      )}
      <h2>{text.title}</h2>
      <p className="muted">{text.summary}</p>
      <div className="chips">
        <span className="chip static">
          <Icon size={14} aria-hidden="true" /> {categoryName}
        </span>
        {e.equipment.map((x) => (
          <span key={x} className="chip static">
            {x === "chair" && <Armchair size={14} aria-hidden="true" />} {equipNames[x] ?? x}
          </span>
        ))}
      </div>

      <ul className="stats">
        <li className="wide">
          <Activity size={18} aria-hidden="true" />
          <span className="small">{t("exercise.load.note")}</span>
          <strong>{loadText(e, age)}</strong>
        </li>
        <li>
          <Gauge level={e.level} />
          <span className="small">{t("exercise.levelTitle")}</span>
          <strong>{t(levelKey(e.level))}</strong>
        </li>
        <li>
          <Check size={18} aria-hidden="true" />
          <span className="small">{t("exercise.forAges")}</span>
          <strong>{e.ages.length === ageGroups.length ? t("exercise.filter.all") : e.ages.map((a) => t(ageKey(a))).join(", ")}</strong>
        </li>
        {e.restSec > 0 && (
          <li className="wide">
            <span className="small">{t("exercise.rest", { n: e.restSec })}</span>
          </li>
        )}
      </ul>

      {e.place === "outdoor" && (
        <ul className="advice">
          <li className="advice-info">
            <Info size={20} aria-hidden="true" />
            <span>{t("exercise.outdoorNote")}</span>
          </li>
        </ul>
      )}

      <h3>{t("exercise.steps")}</h3>
      <ol className="steps ex-steps">
        {text.steps.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>
      {text.tips && text.tips.length > 0 && (
        <>
          <h3>{t("exercise.tips")}</h3>
          <ul className="ex-lines">
            {text.tips.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </>
      )}
      {text.benefits && text.benefits.length > 0 && (
        <>
          <h3>{t("exercise.benefits")}</h3>
          <ul className="ex-lines">
            {text.benefits.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </>
      )}
      {text.care && (
        <ul className="advice">
          <li className="advice-attention">
            <TriangleAlert size={20} aria-hidden="true" />
            <span>
              <strong>{t("exercise.care")}:</strong> {text.care}
            </span>
          </li>
        </ul>
      )}

      <div className="actions two" role="group">
        <button className={e.favorite ? "act on" : "act"} aria-pressed={e.favorite} onClick={() => void toggleFavorite()}>
          <Star size={20} aria-hidden="true" fill={e.favorite ? "currentColor" : "none"} />
          <span>{e.favorite ? t("exercise.unfavorite") : t("exercise.favorite")}</span>
        </button>
      </div>

      <h3>{t("exercise.addToPlan")}</h3>
      <div className="chips" role="group" aria-label={t("exercise.pickDay")}>
        <button className={date === today ? "chip on" : "chip"} aria-pressed={date === today} onClick={() => setDate(today)}>
          {t("exercise.today")}
        </button>
        <button className={date === addDays(today, 1) ? "chip on" : "chip"} aria-pressed={date === addDays(today, 1)} onClick={() => setDate(addDays(today, 1))}>
          {t("exercise.tomorrow")}
        </button>
      </div>
      <label className="block">
        <span className="small">{t("exercise.pickDay")}</span>
        <input type="date" value={date} onChange={(ev) => ev.target.value && setDate(ev.target.value)} />
      </label>
      <button className="btn" disabled={busy || !date} onClick={() => void addToPlan()}>
        <Plus size={20} aria-hidden="true" /> {t("exercise.addToPlan")}
      </button>
      {note && (
        <p className="info" role="status">
          {note}
        </p>
      )}
      <p className="small">{t("exercise.disclaimer")}</p>
    </section>
  );
}

/** Três barras: quantas acendem dá o nível (fácil, média, difícil). */
function Gauge({ level }: { level: string }) {
  const n = level === "easy" ? 1 : level === "medium" ? 2 : 3;
  return (
    <span className="gauge" aria-hidden="true">
      {[1, 2, 3].map((i) => (
        <i key={i} className={i <= n ? "on" : undefined} />
      ))}
    </span>
  );
}

// ---------- Plano (semana e mês) ----------

type PlanProps = {
  content: ExercisesContent;
  /** Muda quando o plano foi alterado fora deste ecrã. */
  version: number;
  onChanged: () => void;
  onOpen: (slug: string) => void;
  onAdd: (date: string) => void;
};

function Plan({ content, version, onChanged, onOpen, onAdd }: PlanProps) {
  const t = useT();
  const locale = useLocale();
  const [mode, setMode] = useState<"week" | "month">("week");
  const [anchor, setAnchor] = useState(localToday());
  const [selected, setSelected] = useState(localToday());
  const [items, setItems] = useState<PlanItem[] | null>(null);
  const [error, setError] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const today = localToday();

  // Intervalo a pedir: a semana, ou as semanas inteiras que cobrem o mês (até 6 linhas).
  const range = useMemo(() => {
    if (mode === "week") {
      const from = weekStart(anchor);
      return { from, to: addDays(from, 6) };
    }
    const first = `${anchor.slice(0, 7)}-01`;
    const last = addDays(`${nextMonth(anchor)}-01`, -1);
    const from = weekStart(first);
    return { from, to: addDays(weekStart(last), 6) };
  }, [mode, anchor]);

  const load = useCallback(() => {
    api<{ items: PlanItem[] }>("GET", `/me/exercise-plan?from=${range.from}&to=${range.to}`).then(
      (r) => {
        setItems(r.items);
        setError(false);
      },
      () => setError(true),
    );
  }, [range.from, range.to]);

  useEffect(() => {
    load();
  }, [load, version]);

  const byDate = useMemo(() => {
    const m = new Map<string, PlanItem[]>();
    for (const i of items ?? []) m.set(i.date, [...(m.get(i.date) ?? []), i]);
    return m;
  }, [items]);

  const days = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i));

  const step = (dir: -1 | 1) => {
    if (mode === "week") setAnchor(addDays(anchor, 7 * dir));
    else setAnchor(addDays(`${dir === 1 ? nextMonth(anchor) : prevMonth(anchor)}-01`, 0));
  };

  const toggleDone = async (i: PlanItem) => {
    setItems((l) => l && l.map((x) => (x.id === i.id ? { ...x, done: !i.done } : x)));
    try {
      await api("PATCH", `/me/exercise-plan/${i.id}`, { done: !i.done });
    } catch {
      setItems((l) => l && l.map((x) => (x.id === i.id ? { ...x, done: i.done } : x)));
    }
  };

  const remove = async (i: PlanItem) => {
    setItems((l) => l && l.filter((x) => x.id !== i.id));
    try {
      await api("DELETE", `/me/exercise-plan/${i.id}`);
    } catch {
      load();
    }
  };

  const repeat = async () => {
    setBusy(true);
    setNote(null);
    try {
      const r = await api<{ added: number }>("POST", "/me/exercise-plan/repeat", { from: mode === "week" ? range.from : selected, weeks: 4 });
      setNote(r.added ? t("exercise.plan.repeated", { n: r.added }) : t("exercise.plan.repeatNothing"));
      onChanged();
    } catch {
      setNote(t("error.generic"));
    } finally {
      setBusy(false);
    }
  };

  if (error) return <p className="error">{t("exercise.plan.loadError")}</p>;

  const visible = (items ?? []).filter((i) => (mode === "week" ? true : i.date.slice(0, 7) === anchor.slice(0, 7)));
  const doneCount = visible.filter((i) => i.done).length;
  const title =
    mode === "week"
      ? `${dateLabel(locale, range.from, { day: "numeric", month: "short" })} – ${dateLabel(locale, range.to, { day: "numeric", month: "short" })}`
      : dateLabel(locale, anchor, { month: "long", year: "numeric" });

  const dayPanel = (date: string) => {
    const list = byDate.get(date) ?? [];
    return (
      <div className={date === today ? "plan-day today" : "plan-day"} key={date}>
        <div className="plan-day-head">
          <strong>{dateLabel(locale, date, { weekday: "long", day: "numeric", month: "short" })}</strong>
          <button type="button" className="link" onClick={() => onAdd(date)}>
            <Plus size={14} aria-hidden="true" /> {t("exercise.plan.add")}
          </button>
        </div>
        {list.length === 0 ? (
          <p className="small">{t("exercise.plan.empty")}</p>
        ) : (
          <ul className="plan-items">
            {list.filter((i) => content.exercises[i.slug]).map((i) => (
              <li key={i.id} className={i.done ? "done" : undefined}>
                <button
                  type="button"
                  className="icon-btn"
                  aria-pressed={i.done}
                  aria-label={i.done ? t("exercise.plan.markUndone") : t("exercise.plan.markDone")}
                  onClick={() => void toggleDone(i)}
                >
                  {i.done ? <CircleCheck size={22} aria-hidden="true" /> : <Circle size={22} aria-hidden="true" />}
                </button>
                <button type="button" className="plan-name" onClick={() => onOpen(i.slug)}>
                  {content.exercises[i.slug]!.title}
                </button>
                <button type="button" className="icon-btn" aria-label={t("exercise.plan.remove")} onClick={() => void remove(i)}>
                  <Trash2 size={18} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  };

  return (
    <>
      <nav className="seg two" aria-label={t("exercise.tab.plan")}>
        <button className={mode === "week" ? "on" : undefined} aria-pressed={mode === "week"} onClick={() => setMode("week")}>
          {t("exercise.plan.week")}
        </button>
        <button className={mode === "month" ? "on" : undefined} aria-pressed={mode === "month"} onClick={() => setMode("month")}>
          {t("exercise.plan.month")}
        </button>
      </nav>

      <div className="plan-nav">
        <button type="button" className="icon-btn" aria-label={t("exercise.plan.prev")} onClick={() => step(-1)}>
          <ChevronLeft size={20} aria-hidden="true" />
        </button>
        <strong className="plan-title">{title}</strong>
        <button type="button" className="icon-btn" aria-label={t("exercise.plan.next")} onClick={() => step(1)}>
          <ChevronRight size={20} aria-hidden="true" />
        </button>
        <button type="button" className="chip" onClick={() => { setAnchor(today); setSelected(today); }}>
          {t("exercise.plan.today")}
        </button>
      </div>

      {!items ? (
        <p className="muted">{t("common.loading")}</p>
      ) : mode === "week" ? (
        <div className="plan-week">{days(range.from, 7).map(dayPanel)}</div>
      ) : (
        <>
          <div className="plan-month" role="grid">
            {days(range.from, 7).map((d) => (
              <span key={d} className="plan-wd" role="columnheader">
                {dateLabel(locale, d, { weekday: "short" })}
              </span>
            ))}
            {days(range.from, daysBetweenInclusive(range.from, range.to)).map((d) => {
              const list = byDate.get(d) ?? [];
              const inMonth = d.slice(0, 7) === anchor.slice(0, 7);
              const done = list.filter((i) => i.done).length;
              return (
                <button
                  key={d}
                  type="button"
                  role="gridcell"
                  className={["plan-cell", inMonth ? "" : "out", d === today ? "today" : "", d === selected ? "sel" : ""].join(" ").trim()}
                  aria-pressed={d === selected}
                  aria-label={`${dateLabel(locale, d, { weekday: "long", day: "numeric", month: "long" })}${list.length ? ` · ${t("exercise.count", { n: list.length })}` : ""}`}
                  onClick={() => setSelected(d)}
                >
                  <span>{Number(d.slice(8))}</span>
                  {list.length > 0 && <i className={done === list.length ? "dot full" : "dot"}>{list.length}</i>}
                </button>
              );
            })}
          </div>
          {dayPanel(selected)}
        </>
      )}

      {visible.length > 0 && (
        <p className="small" role="status">
          {t("exercise.plan.progress", { done: doneCount, total: visible.length })}
        </p>
      )}
      <button type="button" className="btn secondary" disabled={busy} onClick={() => void repeat()}>
        <Repeat size={18} aria-hidden="true" /> {t("exercise.plan.repeat", { n: 4 })}
      </button>
      {note && (
        <p className="info" role="status">
          {note}
        </p>
      )}
      <p className="small">{t("exercise.plan.hint")}</p>
    </>
  );
}

/** "2026-12-15" -> "2027-01" */
function nextMonth(date: string): string {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7));
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}
/** "2026-01-15" -> "2025-12" */
function prevMonth(date: string): string {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7));
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}
function daysBetweenInclusive(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
}
