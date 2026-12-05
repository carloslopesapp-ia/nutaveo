/**
 * Ficha de um exercício: dados (categoria, nível, onde, material, idades, ritmo), textos nos 5 idiomas
 * (título, resumo, Como fazer, Dicas, Benefícios, cuidado), até 5 imagens e 1 vídeo. Guarda sozinho.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Loader2, Plus, Trash2 } from "lucide-react";
import {
  EXERCISE_ADMIN_LIMITS as L,
  EXERCISE_IMAGE_SLOTS,
  NO_EQUIPMENT,
  ageGroups,
  exerciseLevels,
  exerciseMeasures,
  exerciseTextComplete,
  exerciseTextLists,
  measureFields,
  missingExerciseLocales,
  suggestedLoad,
  type AdminExercise,
  type AgeGroup,
  type ExerciseTextFields,
  type ExerciseTextList,
} from "@nutaveo/domain";
import { locales, localeNames, type Locale, type MessageKey } from "@nutaveo/i18n";
import { api } from "@/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, Field, Select, Textarea } from "@/components/form";
import { useT } from "@/i18n";
import { Slot } from "../Media";
import { useErrorText } from "../recipes/shared";
import { ageKey, levelKey, useExerciseCategories, useExerciseEquipment } from "./shared";

type Form = Omit<AdminExercise, "id" | "slug" | "hasImage" | "hasVideo" | "media" | "updatedAt">;
const formFrom = (x: AdminExercise): Form => {
  const texts = Object.fromEntries(
    locales.map((l) => {
      const t = x.texts[l];
      return [l, { title: t?.title ?? "", summary: t?.summary ?? "", steps: t?.steps ?? [], tips: t?.tips ?? [], benefits: t?.benefits ?? [], care: t?.care ?? "" }];
    }),
  );
  const { categoryId, equipment, ages, level, place, sets, measure, amount, restSec, perSide, status } = x;
  return { categoryId, equipment, ages, level, place, sets, measure, amount, restSec, perSide, status, texts };
};
const same = (a: Form, b: Form) => JSON.stringify(a) === JSON.stringify(b);

const LIST_TEXT: Record<ExerciseTextList, { title: MessageKey; hint: MessageKey; add: MessageKey; ph: MessageKey }> = {
  steps: { title: "admin.ex.steps", hint: "admin.ex.stepsHint", add: "admin.ex.addLine", ph: "admin.ex.stepPh" },
  tips: { title: "admin.ex.tips", hint: "admin.ex.tipsHint", add: "admin.ex.addLine", ph: "admin.ex.tipPh" },
  benefits: { title: "admin.ex.benefits", hint: "admin.ex.benefitsHint", add: "admin.ex.addLine", ph: "admin.ex.benefitPh" },
};

const measureMax = { reps: L.repsMax, seconds: L.secondsMax, minutes: L.minutesMax } as const;

export function ExerciseEditor({ id }: { id: string }) {
  const t = useT();
  const errText = useErrorText();
  const { categories, name } = useExerciseCategories();
  const equip = useExerciseEquipment();
  const [ex, setEx] = useState<AdminExercise | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [lang, setLang] = useState<Locale>("pt-PT");
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [version, setVersion] = useState(() => Date.now());
  const base = useRef<Form | null>(null);

  const reload = useCallback(async () => {
    try {
      const x = await api<AdminExercise>("GET", `/admin/exercises/${id}`);
      setEx(x);
      const f = formFrom(x);
      setForm((cur) => (cur && base.current && !same(cur, base.current) ? cur : f));
      base.current = f;
    } catch {
      setMissing(true);
    }
  }, [id]);
  useEffect(() => {
    base.current = null;
    setForm(null);
    void reload();
  }, [reload]);

  const persist = useCallback(
    async (f: Form) => {
      try {
        await api("PUT", `/admin/exercises/${id}`, f);
        base.current = f;
        setError(null);
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
        return true;
      } catch (e) {
        setError(errText(e));
        return false;
      }
    },
    [id, errText],
  );

  // Guarda sozinho 1 segundo depois de parares de escrever.
  useEffect(() => {
    if (!form || !base.current || same(form, base.current)) return;
    const snapshot = form;
    const timer = setTimeout(() => void persist(snapshot), 1000);
    return () => clearTimeout(timer);
  }, [form, persist]);

  if (missing) return <p className="text-sm text-destructive">{t("admin.ex.notFound")}</p>;
  if (!ex || !form) return <Loader2 className="mx-auto mt-10 size-6 animate-spin text-primary" />;

  const text = form.texts[lang]!;
  const setText = (patch: Partial<ExerciseTextFields>) => setForm({ ...form, texts: { ...form.texts, [lang]: { ...text, ...patch } } });
  const toggle = <T extends string>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const num = (v: string, min: number, max: number) => Math.min(max, Math.max(min, Math.floor(Number(v) || 0)));
  const missingLangs = missingExerciseLocales(form.texts, locales);

  async function togglePublish() {
    const next = { ...form!, status: form!.status === "published" ? ("draft" as const) : ("published" as const) };
    if (await persist(next)) setForm(next);
  }
  async function remove() {
    if (!confirm(t("admin.ex.deleteConfirm", { title: form!.texts["pt-PT"]?.title || ex!.slug }))) return;
    await api("DELETE", `/admin/exercises/${id}`);
    location.hash = "#/exercises/list";
  }
  function setEquipment(q: string) {
    let next = toggle(form!.equipment, q);
    if (q === NO_EQUIPMENT && next.includes(NO_EQUIPMENT)) next = [NO_EQUIPMENT];
    else if (q !== NO_EQUIPMENT) next = next.filter((x) => x !== NO_EQUIPMENT);
    setForm({ ...form!, equipment: next.length ? next : [NO_EQUIPMENT] });
  }
  function setAges(a: AgeGroup) {
    const next = toggle(form!.ages, a);
    if (next.length) setForm({ ...form!, ages: ageGroups.filter((g) => next.includes(g)) });
  }

  const loadText = (age: AgeGroup) => {
    const load = suggestedLoad({ sets: form.sets, ...measureFields(form.measure, form.amount) }, age);
    if (load.minutes) return t("exercise.load.duration", { n: load.minutes });
    const side = form.perSide ? "Side" : "";
    if (load.seconds) return t(`exercise.load.timed${side}` as MessageKey, { sets: load.sets, n: load.seconds });
    return t(`exercise.load.reps${side}` as MessageKey, { sets: load.sets, n: load.reps ?? 0 });
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="sm" asChild>
          <a href="#/exercises/list">
            <ArrowLeft /> {t("admin.rb.back")}
          </a>
        </Button>
        <span className={`rounded-full px-2 py-0.5 text-xs ${form.status === "published" ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"}`}>
          {form.status === "published" ? t("admin.ex.status.published") : t("admin.rb.status.draft")}
        </span>
        <code className="text-xs text-muted-foreground">{ex.slug}</code>
        {saved ? <span className="text-sm text-primary">{t("admin.rb.saved")}</span> : null}
        <div className="ml-auto flex gap-2">
          <Button variant="outline" onClick={togglePublish} disabled={form.status === "draft" && missingLangs.length > 0} title={missingLangs.length ? t("admin.ex.publishNeeds") : undefined}>
            {form.status === "published" ? t("admin.rb.unpublish") : t("admin.rb.publish")}
          </Button>
          <Button variant="ghost" size="icon" aria-label={t("admin.remove")} onClick={remove}>
            <Trash2 />
          </Button>
        </div>
      </div>
      {error ? (
        <p role="alert" className="rounded-2xl bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <Card title={t("admin.ex.basics")} hint={t("admin.ex.basicsHint")}>
        <div className="grid gap-3 md:grid-cols-12">
          <Field label={t("admin.rb.category")} className="md:col-span-4">
            <Select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {name(c)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("admin.ex.level")} className="md:col-span-4">
            <Select value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value as Form["level"] })}>
              {exerciseLevels.map((l) => (
                <option key={l} value={l}>
                  {t(levelKey(l))}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("admin.ex.place")} className="md:col-span-4">
            <Select value={form.place} onChange={(e) => setForm({ ...form, place: e.target.value as Form["place"] })}>
              <option value="home">{t("admin.ex.place.home")}</option>
              <option value="outdoor">{t("admin.ex.place.outdoor")}</option>
            </Select>
          </Field>
        </div>
        <Chips label={t("admin.ex.equipment")} items={equip.equipment.map((q) => q.slug)} selected={form.equipment} text={equip.label} onToggle={setEquipment} />
        <Chips label={t("admin.ex.ages")} items={ageGroups} selected={form.ages} text={(a) => t(ageKey(a))} onToggle={setAges} />
      </Card>

      <Card title={t("admin.ex.load")} hint={t("admin.ex.loadHint")}>
        <div className="grid gap-3 md:grid-cols-12">
          <Field label={t("admin.ex.sets")} className="md:col-span-2">
            <Input type="number" min={1} max={L.setsMax} value={form.sets} onChange={(e) => setForm({ ...form, sets: num(e.target.value, 1, L.setsMax) })} />
          </Field>
          <Field label={t("admin.ex.measure")} className="md:col-span-3">
            <Select value={form.measure} onChange={(e) => {
              const measure = e.target.value as Form["measure"];
              setForm({ ...form, measure, amount: Math.min(form.amount, measureMax[measure]) });
            }}>
              {exerciseMeasures.map((m) => (
                <option key={m} value={m}>
                  {t(`admin.ex.measure.${m}` as MessageKey)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("admin.ex.amount")} className="md:col-span-2">
            <Input type="number" min={1} max={measureMax[form.measure]} value={form.amount} onChange={(e) => setForm({ ...form, amount: num(e.target.value, 1, measureMax[form.measure]) })} />
          </Field>
          <Field label={t("admin.ex.rest")} className="md:col-span-2">
            <Input type="number" min={0} max={L.restMax} value={form.restSec} onChange={(e) => setForm({ ...form, restSec: num(e.target.value, 0, L.restMax) })} />
          </Field>
          <label className="flex items-center gap-2 self-end pb-2 text-sm md:col-span-3">
            <input type="checkbox" className="size-4 accent-primary" checked={form.perSide} onChange={(e) => setForm({ ...form, perSide: e.target.checked })} />
            {t("admin.ex.perSide")}
          </label>
        </div>
        <div className="rounded-2xl bg-muted/50 p-3">
          <p className="mb-2 text-xs font-medium text-muted-foreground">{t("admin.ex.byAge")}</p>
          <ul className="grid gap-1 text-sm sm:grid-cols-2">
            {form.ages.map((a) => (
              <li key={a}>
                <strong>{t(ageKey(a))}:</strong> {loadText(a)}
              </li>
            ))}
          </ul>
        </div>
      </Card>

      <Card title={t("admin.ex.texts")} hint={t("admin.ex.textsHint")}>
        <div className="flex flex-wrap gap-2" role="tablist">
          {locales.map((l) => {
            const ok = exerciseTextComplete(form.texts[l]);
            return (
              <Button key={l} role="tab" aria-selected={lang === l} size="sm" variant={lang === l ? "default" : "outline"} onClick={() => setLang(l)}>
                {localeNames[l]}
                <span className={`size-2 rounded-full ${ok ? "bg-primary" : "bg-destructive"}`} aria-label={ok ? t("admin.ex.langOk") : t("admin.ex.langMissing")} />
              </Button>
            );
          })}
        </div>
        <div className="grid gap-3">
          <Field label={t("admin.ex.title")}>
            <Input value={text.title} maxLength={L.titleMax} onChange={(e) => setText({ title: e.target.value })} />
          </Field>
          <Field label={t("admin.ex.summary")}>
            <Textarea value={text.summary} maxLength={L.summaryMax} onChange={(e) => setText({ summary: e.target.value })} />
          </Field>
        </div>
      </Card>

      {exerciseTextLists.map((list) => (
        <LinesCard key={list} title={`${t(LIST_TEXT[list].title)} · ${localeNames[lang]}`} hint={t(LIST_TEXT[list].hint)} add={t(LIST_TEXT[list].add)} ph={t(LIST_TEXT[list].ph)} lines={text[list] ?? []} onChange={(v) => setText({ [list]: v })} />
      ))}

      <Card title={`${t("admin.ex.care")} · ${localeNames[lang]}`} hint={t("admin.ex.careHint")}>
        <Textarea value={text.care ?? ""} maxLength={L.careMax} onChange={(e) => setText({ care: e.target.value })} />
      </Card>

      <Card title={t("admin.ex.media")} hint={t("admin.ex.mediaHint")}>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[...EXERCISE_IMAGE_SLOTS, "video" as const].map((slot) => (
            <Slot
              key={slot}
              kind="exercises"
              slug={ex.slug}
              slot={slot}
              type={slot === "video" ? "video" : "image"}
              has={ex.media[slot] ?? false}
              version={version}
              onChanged={() => {
                setVersion(Date.now());
                void reload();
              }}
            />
          ))}
        </div>
      </Card>
    </>
  );
}

function Chips<T extends string>({ label, items, selected, text, onToggle }: { label: string; items: readonly T[]; selected: T[]; text: (v: T) => string; onToggle: (v: T) => void }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <div className="flex flex-wrap gap-2">
        {items.map((v) => (
          <Button key={v} type="button" size="sm" variant={selected.includes(v) ? "default" : "outline"} aria-pressed={selected.includes(v)} onClick={() => onToggle(v)}>
            {text(v)}
          </Button>
        ))}
      </div>
    </div>
  );
}

/** Lista de linhas (Como fazer, Dicas, Benefícios): escrever, juntar, tirar e mudar de ordem. Guarda com a ficha. */
function LinesCard({ title, hint, add, ph, lines, onChange }: { title: string; hint: string; add: string; ph: string; lines: string[]; onChange: (v: string[]) => void }) {
  const t = useT();
  const move = (i: number, d: -1 | 1) => {
    const next = [...lines];
    [next[i], next[i + d]] = [next[i + d]!, next[i]!];
    onChange(next);
  };
  return (
    <Card title={title} hint={hint}>
      <ol className="flex flex-col gap-2">
        {lines.map((s, i) => (
          <li key={i} className="flex gap-3 rounded-2xl p-3 ring-1 ring-border">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{i + 1}</span>
            <Textarea className="min-h-12 flex-1" value={s} maxLength={L.stepMax} placeholder={ph} onChange={(e) => onChange(lines.map((x, j) => (j === i ? e.target.value : x)))} />
            <div className="flex shrink-0 items-start gap-0.5">
              <Button variant="ghost" size="icon-sm" aria-label={t("admin.rb.up")} disabled={i === 0} onClick={() => move(i, -1)}>
                <ArrowUp />
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label={t("admin.rb.down")} disabled={i === lines.length - 1} onClick={() => move(i, 1)}>
                <ArrowDown />
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label={t("admin.remove")} onClick={() => onChange(lines.filter((_, j) => j !== i))}>
                <Trash2 />
              </Button>
            </div>
          </li>
        ))}
      </ol>
      <div>
        <Button variant="outline" disabled={lines.length >= L.stepsMax} onClick={() => onChange([...lines, ""])}>
          <Plus /> {add}
        </Button>
      </div>
    </Card>
  );
}
