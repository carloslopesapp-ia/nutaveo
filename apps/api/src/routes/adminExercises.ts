/**
 * Painel admin: exercícios (Módulo 9) e as suas categorias.
 *
 * GET/POST        /admin/exercise-categories          PUT/DELETE /admin/exercise-categories/:id
 * GET/POST        /admin/exercise-equipment           PUT/DELETE /admin/exercise-equipment/:id   (material; "none" não se apaga)
 * GET             /admin/exercises?category=&level=&age=&equipment=&status=&q=&locale=
 * POST            /admin/exercises                    { slug, categoryId, title }  cria um rascunho (título em pt-PT)
 * GET/PUT/DELETE  /admin/exercises/:id                PUT = ficha inteira (dados + textos nos 5 idiomas + estado)
 *
 * Imagens (até 5) e vídeo: /admin/media/exercises/:slug/image|image2..image5|video (routes/admin.ts),
 * no R2 exercises/<slug>.webp, exercises/<slug>-2.webp ... -5.webp e exercises/<slug>.mp4.
 * Publicar exige título, resumo e pelo menos um passo nos 5 idiomas. O slug não muda depois de criado.
 */
import { Hono } from "hono";
import { asc, count, eq } from "drizzle-orm";
import { z } from "zod";
import {
  EXERCISE_ADMIN_LIMITS as L,
  NO_EQUIPMENT,
  ageGroups,
  exerciseLevels,
  exerciseMeasures,
  exerciseStatuses,
  missingExerciseLocales,
  type AdminEquipment,
  type AdminExerciseCategory,
} from "@nutaveo/domain";
import { locales, type Locale } from "@nutaveo/i18n";
import { requireAdmin } from "../admin";
import type { AppEnv } from "../context";
import { auditLog, exercise, exerciseCategory, exerciseEquipment, exerciseFavorite, exercisePlan } from "../db/schema";
import { EXERCISE_SLUG, exerciseImageKeys, exerciseVideoKeys, textsOf, toAdminExercise, toListItem } from "../services/exercises";

type E = AppEnv & { Variables: { adminEmail: string } };
export const adminExercises = new Hono<E>();
adminExercises.use("*", requireAdmin);

const newId = (prefix: string) => `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
const audit = (c: { var: AppEnv["Variables"] }, action: string) => c.var.db.insert(auditLog).values({ userId: c.var.userId, action });
const bad = (c: { json: (o: unknown, s: 400) => Response }, code = "invalid") => c.json({ error: code }, 400);
const localeOf = (v: string | undefined): Locale => ((locales as readonly string[]).includes(v ?? "") ? (v as Locale) : "pt-PT");

// ---------- Categorias ----------

const namesSchema = z.object(Object.fromEntries(locales.map((l) => [l, z.string().trim().min(1).max(80)])) as Record<Locale, z.ZodString>);
const categoryInput = z.object({ slug: z.string().regex(/^[a-z0-9_-]{2,40}$/), names: namesSchema, position: z.number().int().min(0).max(999).optional() });

async function categoryList(c: { var: AppEnv["Variables"] }): Promise<AdminExerciseCategory[]> {
  const [cats, counts] = await Promise.all([
    c.var.db.select().from(exerciseCategory).orderBy(asc(exerciseCategory.position), asc(exerciseCategory.slug)),
    c.var.db.select({ id: exercise.categoryId, n: count() }).from(exercise).groupBy(exercise.categoryId),
  ]);
  const n = new Map(counts.map((x) => [x.id, Number(x.n)]));
  return cats.map((k) => ({ id: k.id, slug: k.slug, names: JSON.parse(k.names), position: k.position, exerciseCount: n.get(k.id) ?? 0 }));
}

adminExercises.get("/exercise-categories", async (c) => c.json({ categories: await categoryList(c) }));

adminExercises.post("/exercise-categories", async (c) => {
  const p = categoryInput.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return bad(c);
  const [dup] = await c.var.db.select({ id: exerciseCategory.id }).from(exerciseCategory).where(eq(exerciseCategory.slug, p.data.slug));
  if (dup) return c.json({ error: "slug_taken" }, 409);
  const id = newId("excat");
  await c.var.db.insert(exerciseCategory).values({ id, slug: p.data.slug, names: JSON.stringify(p.data.names), position: p.data.position ?? 999 });
  await audit(c, `admin.exercise-category.create:${p.data.slug}`);
  return c.json({ ok: true, id });
});

adminExercises.put("/exercise-categories/:id", async (c) => {
  const p = categoryInput.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return bad(c);
  const id = c.req.param("id");
  const [cur] = await c.var.db.select().from(exerciseCategory).where(eq(exerciseCategory.id, id));
  if (!cur) return c.json({ error: "not_found" }, 404);
  if (p.data.slug !== cur.slug) {
    const [dup] = await c.var.db.select({ id: exerciseCategory.id }).from(exerciseCategory).where(eq(exerciseCategory.slug, p.data.slug));
    if (dup) return c.json({ error: "slug_taken" }, 409);
  }
  await c.var.db
    .update(exerciseCategory)
    .set({ slug: p.data.slug, names: JSON.stringify(p.data.names), position: p.data.position ?? cur.position, updatedAt: new Date() })
    .where(eq(exerciseCategory.id, id));
  await audit(c, `admin.exercise-category.update:${p.data.slug}`);
  return c.json({ ok: true });
});

adminExercises.delete("/exercise-categories/:id", async (c) => {
  const id = c.req.param("id");
  const [cur] = await c.var.db.select().from(exerciseCategory).where(eq(exerciseCategory.id, id));
  if (!cur) return c.json({ error: "not_found" }, 404);
  const [{ n }] = await c.var.db.select({ n: count() }).from(exercise).where(eq(exercise.categoryId, id));
  if (Number(n) > 0) return c.json({ error: "ex_cat_in_use", exercises: Number(n) }, 409);
  await c.var.db.delete(exerciseCategory).where(eq(exerciseCategory.id, id));
  await audit(c, `admin.exercise-category.delete:${cur.slug}`);
  return c.json({ ok: true });
});

// ---------- Material (cadeira, fita elástica...) ----------

async function equipmentList(c: { var: AppEnv["Variables"] }): Promise<AdminEquipment[]> {
  const [rows, exs] = await Promise.all([
    c.var.db.select().from(exerciseEquipment).orderBy(asc(exerciseEquipment.position), asc(exerciseEquipment.slug)),
    c.var.db.select({ equipment: exercise.equipment }).from(exercise),
  ]);
  const n = new Map<string, number>();
  for (const x of exs) for (const q of JSON.parse(x.equipment) as string[]) n.set(q, (n.get(q) ?? 0) + 1);
  return rows.map((k) => ({ id: k.id, slug: k.slug, names: JSON.parse(k.names), position: k.position, exerciseCount: n.get(k.slug) ?? 0 }));
}

adminExercises.get("/exercise-equipment", async (c) => c.json({ equipment: await equipmentList(c) }));

adminExercises.post("/exercise-equipment", async (c) => {
  const p = categoryInput.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return bad(c);
  const [dup] = await c.var.db.select({ id: exerciseEquipment.id }).from(exerciseEquipment).where(eq(exerciseEquipment.slug, p.data.slug));
  if (dup) return c.json({ error: "equip_slug_taken" }, 409);
  const id = newId("exeq");
  await c.var.db.insert(exerciseEquipment).values({ id, slug: p.data.slug, names: JSON.stringify(p.data.names), position: p.data.position ?? 999 });
  await audit(c, `admin.exercise-equipment.create:${p.data.slug}`);
  return c.json({ ok: true, id });
});

/** Mudar o código do material muda-o também nos exercícios que o usam. O "none" mantém o código. */
adminExercises.put("/exercise-equipment/:id", async (c) => {
  const p = categoryInput.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return bad(c);
  const { db } = c.var;
  const [cur] = await db.select().from(exerciseEquipment).where(eq(exerciseEquipment.id, c.req.param("id")));
  if (!cur) return c.json({ error: "not_found" }, 404);
  const slug = cur.slug === NO_EQUIPMENT ? NO_EQUIPMENT : p.data.slug;
  if (slug !== cur.slug) {
    const [dup] = await db.select({ id: exerciseEquipment.id }).from(exerciseEquipment).where(eq(exerciseEquipment.slug, slug));
    if (dup) return c.json({ error: "equip_slug_taken" }, 409);
    const exs = await db.select({ id: exercise.id, equipment: exercise.equipment }).from(exercise);
    for (const x of exs) {
      const list = JSON.parse(x.equipment) as string[];
      if (list.includes(cur.slug)) await db.update(exercise).set({ equipment: JSON.stringify(list.map((q) => (q === cur.slug ? slug : q))) }).where(eq(exercise.id, x.id));
    }
  }
  await db.update(exerciseEquipment).set({ slug, names: JSON.stringify(p.data.names), position: p.data.position ?? cur.position, updatedAt: new Date() }).where(eq(exerciseEquipment.id, cur.id));
  await audit(c, `admin.exercise-equipment.update:${slug}`);
  return c.json({ ok: true });
});

adminExercises.delete("/exercise-equipment/:id", async (c) => {
  const [cur] = await c.var.db.select().from(exerciseEquipment).where(eq(exerciseEquipment.id, c.req.param("id")));
  if (!cur) return c.json({ error: "not_found" }, 404);
  if (cur.slug === NO_EQUIPMENT) return c.json({ error: "equip_builtin" }, 409);
  const used = (await equipmentList(c)).find((q) => q.id === cur.id)?.exerciseCount ?? 0;
  if (used > 0) return c.json({ error: "equip_in_use", exercises: used }, 409);
  await c.var.db.delete(exerciseEquipment).where(eq(exerciseEquipment.id, cur.id));
  await audit(c, `admin.exercise-equipment.delete:${cur.slug}`);
  return c.json({ ok: true });
});

// ---------- Exercícios ----------

adminExercises.get("/exercises", async (c) => {
  const { category, level, age, equipment, status, q } = c.req.query();
  const locale = localeOf(c.req.query("locale"));
  const rows = await c.var.db.select().from(exercise).orderBy(asc(exercise.position), asc(exercise.slug));
  const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const needle = q?.trim() ? plain(q.trim()) : "";
  const filtered = rows.filter((r) => {
    if (category && r.categoryId !== category) return false;
    if (level && r.level !== level) return false;
    if (status && r.status !== status) return false;
    if (age && !(JSON.parse(r.ages) as string[]).includes(age)) return false;
    if (equipment && !(JSON.parse(r.equipment) as string[]).includes(equipment)) return false;
    if (needle) {
      const texts = textsOf(r);
      const hay = [r.slug, ...Object.values(texts).map((t) => t.title)].map(plain);
      if (!hay.some((h) => h.includes(needle))) return false;
    }
    return true;
  });
  const exercises = await Promise.all(filtered.map((r) => toListItem(r, c.var.photos, locale)));
  return c.json({ exercises });
});

const createInput = z.object({ slug: z.string().trim().toLowerCase().regex(EXERCISE_SLUG), categoryId: z.string().min(1), title: z.string().trim().min(1).max(L.titleMax) });

adminExercises.post("/exercises", async (c) => {
  const p = createInput.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return bad(c);
  const { db } = c.var;
  const [cat] = await db.select({ id: exerciseCategory.id }).from(exerciseCategory).where(eq(exerciseCategory.id, p.data.categoryId));
  if (!cat) return bad(c, "category");
  const [dup] = await db.select({ id: exercise.id }).from(exercise).where(eq(exercise.slug, p.data.slug));
  if (dup) return c.json({ error: "ex_slug_taken" }, 409);
  const id = newId("ex");
  const texts = Object.fromEntries(locales.map((l) => [l, { title: l === "pt-PT" ? p.data.title : "", summary: "", steps: [], tips: [], benefits: [], care: "" }]));
  await db.insert(exercise).values({ id, slug: p.data.slug, categoryId: cat.id, ages: JSON.stringify(ageGroups), texts: JSON.stringify(texts) });
  await audit(c, `admin.exercise.create:${p.data.slug}`);
  return c.json({ ok: true, id });
});

adminExercises.get("/exercises/:id", async (c) => {
  const [r] = await c.var.db.select().from(exercise).where(eq(exercise.id, c.req.param("id")));
  if (!r) return c.json({ error: "not_found" }, 404);
  return c.json(await toAdminExercise(r, c.var.photos));
});

const textInput = z.object({
  title: z.string().trim().max(L.titleMax),
  summary: z.string().trim().max(L.summaryMax),
  steps: z.array(z.string().trim().max(L.stepMax)).max(L.stepsMax),
  tips: z.array(z.string().trim().max(L.stepMax)).max(L.stepsMax).default([]),
  benefits: z.array(z.string().trim().max(L.stepMax)).max(L.stepsMax).default([]),
  care: z.string().trim().max(L.careMax).optional(),
});

const updateInput = z
  .object({
    categoryId: z.string().min(1),
    equipment: z.array(z.string().regex(/^[a-z0-9_-]{2,40}$/)).min(1).max(20),
    ages: z.array(z.enum(ageGroups)).min(1).max(ageGroups.length),
    level: z.enum(exerciseLevels),
    place: z.enum(["home", "outdoor"]),
    sets: z.number().int().min(1).max(L.setsMax),
    measure: z.enum(exerciseMeasures),
    amount: z.number().int().min(1),
    restSec: z.number().int().min(0).max(L.restMax),
    perSide: z.boolean(),
    status: z.enum(exerciseStatuses),
    texts: z.object(Object.fromEntries(locales.map((l) => [l, textInput])) as Record<Locale, typeof textInput>),
  })
  .refine((d) => d.amount <= (d.measure === "minutes" ? L.minutesMax : d.measure === "seconds" ? L.secondsMax : L.repsMax));

adminExercises.put("/exercises/:id", async (c) => {
  const p = updateInput.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return bad(c);
  const id = c.req.param("id");
  const { db } = c.var;
  const [cur] = await db.select().from(exercise).where(eq(exercise.id, id));
  if (!cur) return c.json({ error: "not_found" }, 404);
  const d = p.data;
  const [cat] = await db.select({ id: exerciseCategory.id }).from(exerciseCategory).where(eq(exerciseCategory.id, d.categoryId));
  if (!cat) return bad(c, "category");
  const known = new Set((await db.select({ slug: exerciseEquipment.slug }).from(exerciseEquipment)).map((q) => q.slug));
  if (d.equipment.some((q) => !known.has(q))) return bad(c, "equipment");
  // "Sem material" não se junta a outro material.
  const equipment = d.equipment.includes("none") && d.equipment.length > 1 ? d.equipment.filter((q) => q !== "none") : [...new Set(d.equipment)];
  const ages = ageGroups.filter((a) => d.ages.includes(a));
  const texts = Object.fromEntries(locales.map((l) => [l, { ...d.texts[l], steps: d.texts[l].steps.filter(Boolean), tips: d.texts[l].tips.filter(Boolean), benefits: d.texts[l].benefits.filter(Boolean), care: d.texts[l].care ?? "" }]));
  if (d.status === "published") {
    const missing = missingExerciseLocales(texts, locales);
    if (missing.length) return c.json({ error: "ex_incomplete", detail: missing.join(", "), missing }, 422);
  }
  await db
    .update(exercise)
    .set({
      categoryId: d.categoryId,
      equipment: JSON.stringify(equipment),
      ages: JSON.stringify(ages),
      level: d.level,
      place: d.place,
      sets: d.sets,
      measure: d.measure,
      amount: d.amount,
      restSec: d.restSec,
      perSide: d.perSide,
      status: d.status,
      texts: JSON.stringify(texts),
      updatedAt: new Date(),
    })
    .where(eq(exercise.id, id));
  if (d.status !== cur.status) await audit(c, `admin.exercise.${d.status}:${cur.slug}`);
  return c.json({ ok: true });
});

/** Apaga o exercício, a imagem e o vídeo, e tira-o dos favoritos e dos planos (para esconder sem apagar: voltar a rascunho). */
adminExercises.delete("/exercises/:id", async (c) => {
  const { db, photos } = c.var;
  const [cur] = await db.select().from(exercise).where(eq(exercise.id, c.req.param("id")));
  if (!cur) return c.json({ error: "not_found" }, 404);
  await photos.delete([...exerciseImageKeys(cur.slug), ...exerciseVideoKeys(cur.slug)]);
  await db.delete(exerciseFavorite).where(eq(exerciseFavorite.slug, cur.slug));
  await db.delete(exercisePlan).where(eq(exercisePlan.slug, cur.slug));
  await db.delete(exercise).where(eq(exercise.id, cur.id));
  await audit(c, `admin.exercise.delete:${cur.slug}`);
  return c.json({ ok: true });
});
