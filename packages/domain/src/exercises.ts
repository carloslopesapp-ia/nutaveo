/**
 * Módulo 9: exercício físico em casa (regras e dados sem texto; os textos estão em @nutaveo/i18n/exercises).
 *
 * Analogia: um ficheiro de fichas de treino. Cada ficha diz o material, as idades a que serve e o ritmo de
 * referência (séries, repetições ou segundos); as palavras (título, passos) vêm do idioma da pessoa.
 * O planeamento é um calendário: a pessoa põe fichas em dias e vai marcando o que fez.
 *
 * Para juntar um exercício: uma entrada em `exercises` + os textos nos 5 idiomas
 * (packages/i18n/src/content/exercises). Os testes não deixam esquecer nenhum idioma.
 *
 * Linguagem informativa: nunca diagnósticos nem prescrições. Os números são valores de referência.
 */
import { ageFromBirthYear } from "./index";

// ---------- Categorias, idades, material ----------

export const exerciseCategories = ["upper", "legs", "core", "cardio", "balance", "stretch", "outdoor"] as const;
export type ExerciseCategory = (typeof exerciseCategories)[number];
export const isExerciseCategory = (v: string): v is ExerciseCategory => (exerciseCategories as readonly string[]).includes(v);

/** Faixas etárias (a idade mínima da Nutaveo é 16). */
export const ageGroups = ["a16_29", "a30_49", "a50_64", "a65_plus"] as const;
export type AgeGroup = (typeof ageGroups)[number];
export const isAgeGroup = (v: string): v is AgeGroup => (ageGroups as readonly string[]).includes(v);

/** Material: "none" = só o peso do corpo. */
export const equipmentList = ["none", "chair", "broomstick", "band", "ball"] as const;
export type Equipment = (typeof equipmentList)[number];
export const isEquipment = (v: string): v is Equipment => (equipmentList as readonly string[]).includes(v);

export const exerciseLevels = ["easy", "medium", "hard"] as const;
export type ExerciseLevel = (typeof exerciseLevels)[number];

export const EXERCISE_LIMITS = {
  /** Exercícios por dia no plano. */
  maxPerDay: 12,
  /** Dias que uma consulta do plano pode abranger (o mês inteiro com folga). */
  maxWindowDays: 62,
  /** Semanas seguintes a que se pode repetir uma semana do plano. */
  maxRepeatWeeks: 8,
  /** Quanto o plano pode andar para trás ou para a frente da data de hoje. */
  maxDaysAround: 400,
} as const;

// ---------- Exercícios ----------

export type ExerciseDef = {
  slug: string;
  category: ExerciseCategory;
  /** O que é preciso (sem material = ["none"]). */
  equipment: Equipment[];
  /** Faixas etárias a que serve bem. */
  ages: AgeGroup[];
  level: ExerciseLevel;
  /** Em casa ou ao ar livre (caminhada e corrida). */
  place: "home" | "outdoor";
  /** Séries de referência (1 nos exercícios de duração). */
  sets: number;
  /** Repetições por série (se a série conta repetições). */
  reps?: number;
  /** Segundos por série (se a série conta tempo, como a prancha). */
  seconds?: number;
  /** Minutos no total (caminhada, corrida). */
  minutes?: number;
  /** Descanso entre séries, em segundos. */
  restSec: number;
  /** Os números valem para cada lado do corpo. */
  perSide?: true;
};

const ALL: AgeGroup[] = ["a16_29", "a30_49", "a50_64", "a65_plus"];
const UNDER_65: AgeGroup[] = ["a16_29", "a30_49", "a50_64"];
const UNDER_50: AgeGroup[] = ["a16_29", "a30_49"];
const N: Equipment[] = ["none"];

export const exercises: ExerciseDef[] = [
  // Braços e peito
  { slug: "wall-push-ups", category: "upper", equipment: N, ages: ALL, level: "easy", place: "home", sets: 2, reps: 10, restSec: 45 },
  { slug: "push-ups-knees", category: "upper", equipment: N, ages: ALL, level: "easy", place: "home", sets: 3, reps: 8, restSec: 60 },
  { slug: "push-ups", category: "upper", equipment: N, ages: UNDER_65, level: "medium", place: "home", sets: 3, reps: 10, restSec: 60 },
  { slug: "chair-dips", category: "upper", equipment: ["chair"], ages: UNDER_65, level: "medium", place: "home", sets: 3, reps: 8, restSec: 60 },
  { slug: "band-row", category: "upper", equipment: ["band"], ages: ALL, level: "medium", place: "home", sets: 3, reps: 12, restSec: 45 },
  { slug: "band-lateral-raise", category: "upper", equipment: ["band"], ages: ALL, level: "easy", place: "home", sets: 3, reps: 12, restSec: 45 },
  { slug: "band-curl", category: "upper", equipment: ["band"], ages: ALL, level: "easy", place: "home", sets: 3, reps: 12, restSec: 45 },
  { slug: "broomstick-press", category: "upper", equipment: ["broomstick"], ages: ALL, level: "easy", place: "home", sets: 3, reps: 12, restSec: 45 },
  // Pernas e glúteos
  { slug: "chair-squat", category: "legs", equipment: ["chair"], ages: ALL, level: "easy", place: "home", sets: 3, reps: 10, restSec: 45 },
  { slug: "squat", category: "legs", equipment: N, ages: UNDER_65, level: "medium", place: "home", sets: 3, reps: 12, restSec: 60 },
  { slug: "lunges", category: "legs", equipment: N, ages: UNDER_65, level: "medium", place: "home", sets: 3, reps: 8, restSec: 60, perSide: true },
  { slug: "glute-bridge", category: "legs", equipment: N, ages: ALL, level: "easy", place: "home", sets: 3, reps: 12, restSec: 45 },
  { slug: "calf-raises", category: "legs", equipment: ["chair"], ages: ALL, level: "easy", place: "home", sets: 3, reps: 15, restSec: 30 },
  { slug: "band-side-steps", category: "legs", equipment: ["band"], ages: ALL, level: "medium", place: "home", sets: 3, reps: 10, restSec: 45, perSide: true },
  { slug: "ball-wall-squat", category: "legs", equipment: ["ball"], ages: UNDER_65, level: "medium", place: "home", sets: 3, seconds: 30, restSec: 45 },
  // Abdominais e tronco
  { slug: "crunches", category: "core", equipment: N, ages: UNDER_65, level: "medium", place: "home", sets: 3, reps: 15, restSec: 45 },
  { slug: "plank", category: "core", equipment: N, ages: UNDER_65, level: "medium", place: "home", sets: 3, seconds: 30, restSec: 45 },
  { slug: "knee-plank", category: "core", equipment: N, ages: ALL, level: "easy", place: "home", sets: 3, seconds: 20, restSec: 45 },
  { slug: "dead-bug", category: "core", equipment: N, ages: ALL, level: "easy", place: "home", sets: 3, reps: 8, restSec: 45, perSide: true },
  { slug: "bird-dog", category: "core", equipment: N, ages: ALL, level: "easy", place: "home", sets: 3, reps: 8, restSec: 45, perSide: true },
  { slug: "ball-crunch", category: "core", equipment: ["ball"], ages: UNDER_65, level: "medium", place: "home", sets: 3, reps: 12, restSec: 45 },
  { slug: "seated-knee-raise", category: "core", equipment: ["chair"], ages: ALL, level: "easy", place: "home", sets: 3, reps: 10, restSec: 45, perSide: true },
  { slug: "broomstick-twist", category: "core", equipment: ["broomstick"], ages: UNDER_65, level: "medium", place: "home", sets: 3, reps: 12, restSec: 45 },
  // Cardio em casa
  { slug: "march-in-place", category: "cardio", equipment: N, ages: ALL, level: "easy", place: "home", sets: 3, seconds: 60, restSec: 30 },
  { slug: "shadow-boxing", category: "cardio", equipment: N, ages: ALL, level: "easy", place: "home", sets: 3, seconds: 45, restSec: 30 },
  { slug: "jumping-jacks", category: "cardio", equipment: N, ages: UNDER_50, level: "medium", place: "home", sets: 3, seconds: 30, restSec: 30 },
  { slug: "high-knees", category: "cardio", equipment: N, ages: UNDER_50, level: "hard", place: "home", sets: 3, seconds: 30, restSec: 30 },
  // Equilíbrio e mobilidade
  { slug: "single-leg-stand", category: "balance", equipment: ["chair"], ages: ALL, level: "easy", place: "home", sets: 3, seconds: 20, restSec: 30, perSide: true },
  { slug: "heel-to-toe-walk", category: "balance", equipment: N, ages: ALL, level: "easy", place: "home", sets: 3, reps: 10, restSec: 30 },
  { slug: "arm-circles", category: "balance", equipment: N, ages: ALL, level: "easy", place: "home", sets: 2, reps: 10, restSec: 20 },
  // Alongamentos
  { slug: "cat-cow", category: "stretch", equipment: N, ages: ALL, level: "easy", place: "home", sets: 2, reps: 8, restSec: 20 },
  { slug: "hamstring-stretch-chair", category: "stretch", equipment: ["chair"], ages: ALL, level: "easy", place: "home", sets: 2, seconds: 30, restSec: 15, perSide: true },
  { slug: "broomstick-shoulder-stretch", category: "stretch", equipment: ["broomstick"], ages: ALL, level: "easy", place: "home", sets: 2, reps: 10, restSec: 20 },
  { slug: "child-pose", category: "stretch", equipment: N, ages: UNDER_65, level: "easy", place: "home", sets: 2, seconds: 30, restSec: 15 },
  // Ao ar livre
  { slug: "brisk-walk", category: "outdoor", equipment: N, ages: ALL, level: "easy", place: "outdoor", sets: 1, minutes: 30, restSec: 0 },
  { slug: "easy-run", category: "outdoor", equipment: N, ages: UNDER_65, level: "medium", place: "outdoor", sets: 1, minutes: 20, restSec: 0 },
];

export const exerciseSlugs = exercises.map((e) => e.slug);
export const exerciseBySlug = (slug: string): ExerciseDef | undefined => exercises.find((e) => e.slug === slug);

export type ExerciseKind = "reps" | "timed" | "duration";
export const exerciseKind = (e: Pick<ExerciseDef, "reps" | "seconds" | "minutes">): ExerciseKind => (e.minutes ? "duration" : e.seconds ? "timed" : "reps");

// ---------- Ritmo de referência por idade ----------

const AGE_FACTOR: Record<AgeGroup, number> = { a16_29: 1, a30_49: 1, a50_64: 0.85, a65_plus: 0.7 };
const to5 = (n: number) => Math.max(5, Math.round(n / 5) * 5);

export type Load = { sets: number; reps?: number; seconds?: number; minutes?: number };

/**
 * Valores de referência para a faixa etária: quem tem mais idade começa com menos repetições, tempo e séries.
 * São só números para quem não sabe por onde começar; a app diz sempre para ir ao ritmo do corpo.
 */
export function suggestedLoad(def: Pick<ExerciseDef, "sets" | "reps" | "seconds" | "minutes">, age: AgeGroup): Load {
  const f = AGE_FACTOR[age];
  const sets = age === "a65_plus" ? Math.min(def.sets, 2) : def.sets;
  if (def.minutes) return { sets, minutes: to5(def.minutes * f) };
  if (def.seconds) return { sets, seconds: to5(def.seconds * f) };
  return { sets, reps: Math.max(5, Math.round((def.reps ?? 10) * f)) };
}

/** Faixa etária a partir do ano de nascimento do perfil (null se a pessoa não o deu). */
export function ageGroupFromBirthYear(birthYear: number | null | undefined, now = new Date()): AgeGroup | null {
  if (!birthYear) return null;
  const age = ageFromBirthYear(birthYear, now);
  if (age < 16 || age > 120) return null;
  return age < 30 ? "a16_29" : age < 50 ? "a30_49" : age < 65 ? "a50_64" : "a65_plus";
}

// ---------- Datas do plano (AAAA-MM-DD, sempre em UTC para as contas não dependerem do fuso) ----------

export const isPlanDate = (s: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Diferença em dias (b - a). */
export const daysBetween = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** Segunda-feira da semana da data (a semana do plano começa à segunda em todos os países). */
export function weekStart(date: string): string {
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay(); // 0 = domingo
  return addDays(date, -((dow + 6) % 7));
}

// ---------- Tipos da API ----------

/**
 * As palavras de um exercício num idioma: "Como fazer" (steps), "Dicas" (tips), "Benefícios" (benefits)
 * e um cuidado. Dicas e benefícios são opcionais.
 */
export type ExerciseTextFields = { title: string; summary: string; steps: string[]; tips?: string[]; benefits?: string[]; care?: string };

/** As três listas da ficha, pela ordem em que aparecem. */
export const exerciseTextLists = ["steps", "tips", "benefits"] as const;
export type ExerciseTextList = (typeof exerciseTextLists)[number];

/** Molduras de imagem de um exercício (até 5) + 1 vídeo. A 1.ª imagem é a principal. */
export const EXERCISE_IMAGE_SLOTS = ["image", "image2", "image3", "image4", "image5"] as const;

/**
 * Um exercício como a app o recebe: os números + as palavras no idioma pedido.
 * A categoria é o código de uma categoria da base de dados (as 7 de origem ou outras criadas no painel).
 */
export type ExerciseSummary = Omit<ExerciseDef, "category" | "equipment"> & { category: string; equipment: string[]; favorite: boolean; text: ExerciseTextFields };
export type ExerciseCategoryInfo = { slug: string; name: string };
/** `equipment`: o material (código + nome no idioma), gerido no painel. "none" = sem material. */
export type ExercisesResponse = { exercises: ExerciseSummary[]; categories: ExerciseCategoryInfo[]; equipment: ExerciseCategoryInfo[]; ageGroup: AgeGroup | null };

// ---------- Painel admin (exercícios na base de dados) ----------

export const EXERCISE_ADMIN_LIMITS = {
  titleMax: 80,
  summaryMax: 300,
  stepMax: 400,
  /** Linhas por lista (como fazer, dicas, benefícios). */
  stepsMax: 12,
  careMax: 300,
  setsMax: 10,
  repsMax: 100,
  secondsMax: 600,
  minutesMax: 180,
  restMax: 600,
} as const;

export const exerciseStatuses = ["draft", "published"] as const;
export type ExerciseStatus = (typeof exerciseStatuses)[number];

export const exerciseMeasures = ["reps", "seconds", "minutes"] as const;
export type ExerciseMeasure = (typeof exerciseMeasures)[number];

export type AdminExerciseCategory = { id: string; slug: string; names: Record<string, string>; position: number; exerciseCount: number };
/** Material (cadeira, fita elástica...): mesma forma que a categoria. O "none" (sem material) não se apaga. */
export type AdminEquipment = AdminExerciseCategory;
export const NO_EQUIPMENT = "none";

export type AdminExercise = {
  id: string;
  slug: string;
  categoryId: string;
  /** Códigos do material (tabela exercise_equipment). */
  equipment: string[];
  ages: AgeGroup[];
  level: ExerciseLevel;
  place: "home" | "outdoor";
  sets: number;
  /** Como se conta cada série e quanto. */
  measure: ExerciseMeasure;
  amount: number;
  restSec: number;
  perSide: boolean;
  status: ExerciseStatus;
  /** Palavras por idioma (pt-PT, pt-BR, es-ES, en-GB, en-US). */
  texts: Record<string, ExerciseTextFields>;
  hasImage: boolean;
  hasVideo: boolean;
  /** Que molduras têm ficheiro (image, image2..image5, video). */
  media: Record<string, boolean>;
  updatedAt: string;
};

export type AdminExerciseListItem = {
  id: string;
  slug: string;
  categoryId: string;
  title: string;
  level: ExerciseLevel;
  ages: AgeGroup[];
  equipment: string[];
  status: ExerciseStatus;
  /** Idiomas com título, resumo ou passos em falta. */
  missingLocales: string[];
  hasImage: boolean;
  hasVideo: boolean;
  updatedAt: string;
};

/** Um texto está completo com título, resumo e pelo menos um passo. */
export const exerciseTextComplete = (t: ExerciseTextFields | undefined): boolean =>
  !!t && !!t.title.trim() && !!t.summary.trim() && t.steps.some((s) => s.trim());

/** Idiomas que ainda não têm o texto completo (para publicar têm de estar todos). */
export const missingExerciseLocales = (texts: Record<string, ExerciseTextFields>, locales: readonly string[]): string[] =>
  locales.filter((l) => !exerciseTextComplete(texts[l]));

/** Passa a medida do painel (combo + número) para os campos da ficha (reps, seconds ou minutes). */
export const measureFields = (measure: ExerciseMeasure, amount: number): Pick<ExerciseDef, "reps" | "seconds" | "minutes"> =>
  measure === "minutes" ? { minutes: amount } : measure === "seconds" ? { seconds: amount } : { reps: amount };
export type PlanItem = { id: number; date: string; slug: string; done: boolean };
