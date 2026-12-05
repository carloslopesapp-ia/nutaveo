/**
 * Exercícios na base de dados (painel admin e app).
 * Analogia: o ficheiro de fichas passou do código para uma gaveta (tabela `exercise`); o painel escreve, a app lê só as publicadas.
 */
import { asc, eq } from "drizzle-orm";
import {
  EXERCISE_IMAGE_SLOTS,
  exerciseMeasures,
  mediaKeys,
  measureFields,
  missingExerciseLocales,
  type AdminExercise,
  type AdminExerciseListItem,
  type AgeGroup,
  type ExerciseCategoryInfo,
  type ExerciseLevel,
  type ExerciseMeasure,
  type ExerciseStatus,
  type ExerciseSummary,
  type ExerciseTextFields,
} from "@nutaveo/domain";
import { locales, type Locale } from "@nutaveo/i18n";
import type { Db } from "../db/client";
import { exercise, exerciseCategory, exerciseEquipment } from "../db/schema";
import type { PhotoStore } from "../storage/photos";

export type ExerciseRow = typeof exercise.$inferSelect;

/** Chaves possíveis no R2 (as mesmas que a app lê em /exercises/:slug/image|video). */
export const exerciseImageKeys = (slug: string) => EXERCISE_IMAGE_SLOTS.flatMap((slot) => mediaKeys("exercises", slug, slot));
export const exerciseVideoKeys = (slug: string) => mediaKeys("exercises", slug, "video");
/** Minúsculas, algarismos e hífenes; não acaba em -2..-5 (são os nomes das imagens extra de outro exercício). */
export const EXERCISE_SLUG = /^(?!.*-[2-5]$)[a-z0-9][a-z0-9-]{1,59}$/;

const parse = <T>(s: string, fallback: T): T => {
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
};

export const textsOf = (r: ExerciseRow): Record<string, ExerciseTextFields> => parse(r.texts, {});
/** Lista sem linhas vazias (dicas e benefícios podem faltar nos exercícios antigos). */
const lines = (l: string[] | undefined) => (l ?? []).map((x) => x.trim()).filter(Boolean);

const measureOf = (r: ExerciseRow): ExerciseMeasure => ((exerciseMeasures as readonly string[]).includes(r.measure) ? (r.measure as ExerciseMeasure) : "reps");

async function anyExists(photos: PhotoStore, keys: string[]) {
  return (await Promise.all(keys.map((k) => photos.exists(k)))).some(Boolean);
}

export async function toAdminExercise(r: ExerciseRow, photos: PhotoStore): Promise<AdminExercise> {
  const slots = [...EXERCISE_IMAGE_SLOTS, "video"];
  const found = await Promise.all(slots.map((slot) => anyExists(photos, mediaKeys("exercises", r.slug, slot))));
  const media = Object.fromEntries(slots.map((slot, i) => [slot, found[i]!]));
  const hasImage = !!media.image;
  const hasVideo = !!media.video;
  return {
    id: r.id,
    slug: r.slug,
    categoryId: r.categoryId,
    equipment: parse<string[]>(r.equipment, ["none"]),
    ages: parse<AgeGroup[]>(r.ages, []),
    level: r.level as ExerciseLevel,
    place: r.place === "outdoor" ? "outdoor" : "home",
    sets: r.sets,
    measure: measureOf(r),
    amount: r.amount,
    restSec: r.restSec,
    perSide: r.perSide,
    status: r.status as ExerciseStatus,
    texts: textsOf(r),
    hasImage,
    hasVideo,
    media,
    updatedAt: r.updatedAt.toISOString(),
  };
}

export async function toListItem(r: ExerciseRow, photos: PhotoStore, locale: Locale): Promise<AdminExerciseListItem> {
  const a = await toAdminExercise(r, photos);
  return {
    id: a.id,
    slug: a.slug,
    categoryId: a.categoryId,
    title: a.texts[locale]?.title || a.texts["pt-PT"]?.title || a.slug,
    level: a.level,
    ages: a.ages,
    equipment: a.equipment,
    status: a.status,
    missingLocales: missingExerciseLocales(a.texts, locales),
    hasImage: a.hasImage,
    hasVideo: a.hasVideo,
    updatedAt: a.updatedAt,
  };
}

/** O que a app recebe: só os exercícios publicados, com as palavras no idioma pedido (ou pt-PT se faltar). */
export async function publishedExercises(db: Db, locale: Locale): Promise<{ exercises: Omit<ExerciseSummary, "favorite">[]; categories: ExerciseCategoryInfo[]; equipment: ExerciseCategoryInfo[] }> {
  const [cats, rows, equip] = await Promise.all([
    db.select().from(exerciseCategory).orderBy(asc(exerciseCategory.position), asc(exerciseCategory.slug)),
    db.select().from(exercise).where(eq(exercise.status, "published")).orderBy(asc(exercise.position), asc(exercise.slug)),
    db.select().from(exerciseEquipment).orderBy(asc(exerciseEquipment.position), asc(exerciseEquipment.slug)),
  ]);
  const nameIn = (json: string, slug: string) => {
    const names = parse<Record<string, string>>(json, {});
    return names[locale] || names["pt-PT"] || slug;
  };
  const catOrder = new Map(cats.map((c, i) => [c.id, i]));
  const catSlug = new Map(cats.map((c) => [c.id, c.slug]));
  rows.sort((a, b) => (catOrder.get(a.categoryId) ?? 999) - (catOrder.get(b.categoryId) ?? 999));
  const used = new Set(rows.map((r) => r.categoryId));
  const usedEquip = new Set(rows.flatMap((r) => parse<string[]>(r.equipment, [])));
  return {
    categories: cats.filter((c) => used.has(c.id)).map((c) => ({ slug: c.slug, name: nameIn(c.names, c.slug) })),
    equipment: equip.filter((q) => usedEquip.has(q.slug)).map((q) => ({ slug: q.slug, name: nameIn(q.names, q.slug) })),
    exercises: rows.map((r) => {
      const texts = textsOf(r);
      const t = texts[locale]?.title ? texts[locale]! : texts["pt-PT"] ?? { title: r.slug, summary: "", steps: [] };
      const text: ExerciseTextFields = { title: t.title, summary: t.summary, steps: lines(t.steps), tips: lines(t.tips), benefits: lines(t.benefits), ...(t.care?.trim() ? { care: t.care } : {}) };
      return {
        slug: r.slug,
        category: catSlug.get(r.categoryId) ?? "",
        equipment: parse<string[]>(r.equipment, ["none"]),
        ages: parse<AgeGroup[]>(r.ages, []),
        level: r.level as ExerciseLevel,
        place: r.place === "outdoor" ? "outdoor" : "home",
        sets: r.sets,
        ...measureFields(measureOf(r), r.amount),
        restSec: r.restSec,
        ...(r.perSide ? { perSide: true as const } : {}),
        text,
      };
    }),
  };
}

/** Slugs publicados (para validar favoritos e o plano). */
export async function publishedSlugs(db: Db): Promise<Set<string>> {
  const rows = await db.select({ slug: exercise.slug }).from(exercise).where(eq(exercise.status, "published"));
  return new Set(rows.map((r) => r.slug));
}
