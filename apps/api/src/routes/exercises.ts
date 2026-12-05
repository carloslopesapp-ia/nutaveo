/**
 * Módulo 9: exercício físico em casa.
 *
 * GET    /me/exercises?locale=pt-PT     lista publicada na base de dados (painel admin), com textos no idioma,
 *                                       categorias, favoritos e a faixa etária do perfil
 * PUT    /me/exercises/:slug/favorite   { favorite: boolean }
 *
 * GET    /me/exercise-plan?from=&to=    itens do plano nesse intervalo (AAAA-MM-DD, máx. 62 dias)
 * POST   /me/exercise-plan              { date, slugs: string[] } junta exercícios a um dia
 * POST   /me/exercise-plan/repeat       { from, weeks } copia a semana de `from` para as semanas seguintes
 * PATCH  /me/exercise-plan/:id          { done: boolean }
 * DELETE /me/exercise-plan/:id
 *
 * GET    /exercises/:slug/image         imagem principal (pública; R2 exercises/<slug>.webp|jpg)
 * GET    /exercises/:slug/image2..5     imagens extra (R2 exercises/<slug>-2.webp ... -5.webp)
 * GET    /exercises/:slug/video         vídeo (público; R2 exercises/<slug>.mp4|webm, com Range para o Safari)
 *
 * O plano e os favoritos apagam-se com a conta e vão na exportação RGPD. Não usa dados de saúde.
 */
import { Hono } from "hono";
import { and, asc, between, eq } from "drizzle-orm";
import { z } from "zod";
import {
  EXERCISE_LIMITS,
  addDays,
  ageGroupFromBirthYear,
  daysBetween,
  isPlanDate,
  mediaKeys,
  weekStart,
  type ExercisesResponse,
  type PlanItem,
} from "@nutaveo/domain";
import type { AppEnv } from "../context";
import { schema } from "../db/client";
import { requireSession } from "../session";
import { locales, type Locale } from "@nutaveo/i18n";
import { EXERCISE_SLUG, publishedExercises, publishedSlugs } from "../services/exercises";

const { exerciseFavorite, exercisePlan, profile } = schema;

const planDate = z.string().refine(isPlanDate);
const todayUtc = () => new Date().toISOString().slice(0, 10);
/** O plano não anda mais de ~13 meses para trás ou para a frente. */
const inReach = (date: string) => Math.abs(daysBetween(todayUtc(), date)) <= EXERCISE_LIMITS.maxDaysAround;

export const exercisesRoutes = new Hono<AppEnv>();
exercisesRoutes.use("*", requireSession);

exercisesRoutes.get("/", async (c) => {
  const { db, userId } = c.var;
  const q = c.req.query("locale") ?? "";
  const locale: Locale = (locales as readonly string[]).includes(q) ? (q as Locale) : "pt-PT";
  const [favorites, [p], published] = await Promise.all([
    db.select({ slug: exerciseFavorite.slug }).from(exerciseFavorite).where(eq(exerciseFavorite.userId, userId)),
    db.select({ birthYear: profile.birthYear }).from(profile).where(eq(profile.userId, userId)),
    publishedExercises(db, locale),
  ]);
  const fav = new Set(favorites.map((f) => f.slug));
  const body: ExercisesResponse = {
    exercises: published.exercises.map((e) => ({ ...e, favorite: fav.has(e.slug) })),
    categories: published.categories,
    equipment: published.equipment,
    ageGroup: ageGroupFromBirthYear(p?.birthYear),
  };
  return c.json(body);
});

exercisesRoutes.put("/:slug/favorite", async (c) => {
  const slug = c.req.param("slug");
  if (!(await publishedSlugs(c.var.db)).has(slug)) return c.json({ error: "not_found" }, 404);
  const def = { slug };
  const parsed = z.object({ favorite: z.boolean() }).safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "invalid" }, 400);
  const { db, userId } = c.var;
  if (parsed.data.favorite) await db.insert(exerciseFavorite).values({ userId, slug: def.slug }).onConflictDoNothing();
  else await db.delete(exerciseFavorite).where(and(eq(exerciseFavorite.userId, userId), eq(exerciseFavorite.slug, def.slug)));
  return c.json({ favorite: parsed.data.favorite });
});

// ---------- Plano ----------

export const planRoutes = new Hono<AppEnv>();
planRoutes.use("*", requireSession);

const toItem = (r: typeof exercisePlan.$inferSelect): PlanItem => ({ id: r.id, date: r.date, slug: r.slug, done: r.done });

planRoutes.get("/", async (c) => {
  const q = z.object({ from: planDate, to: planDate }).safeParse({ from: c.req.query("from"), to: c.req.query("to") });
  if (!q.success || q.data.to < q.data.from || daysBetween(q.data.from, q.data.to) > EXERCISE_LIMITS.maxWindowDays) return c.json({ error: "invalid" }, 400);
  const rows = await c.var.db
    .select()
    .from(exercisePlan)
    .where(and(eq(exercisePlan.userId, c.var.userId), between(exercisePlan.date, q.data.from, q.data.to)))
    .orderBy(asc(exercisePlan.date), asc(exercisePlan.id));
  return c.json({ items: rows.map(toItem) });
});

const addBody = z.object({ date: planDate, slugs: z.array(z.string()).min(1).max(EXERCISE_LIMITS.maxPerDay) });

planRoutes.post("/", async (c) => {
  const parsed = addBody.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success || !inReach(parsed.data.date)) return c.json({ error: "invalid" }, 400);
  const slugs = [...new Set(parsed.data.slugs)];
  const known = await publishedSlugs(c.var.db);
  if (slugs.some((s) => !known.has(s))) return c.json({ error: "invalid" }, 400);
  const { db, userId } = c.var;
  const { date } = parsed.data;
  const existing = await db.select({ slug: exercisePlan.slug }).from(exercisePlan).where(and(eq(exercisePlan.userId, userId), eq(exercisePlan.date, date)));
  const have = new Set(existing.map((e) => e.slug));
  const fresh = slugs.filter((s) => !have.has(s));
  if (have.size + fresh.length > EXERCISE_LIMITS.maxPerDay) return c.json({ error: "day_full" }, 409);
  if (fresh.length) await db.insert(exercisePlan).values(fresh.map((slug) => ({ userId, date, slug }))).onConflictDoNothing();
  return c.json({ added: fresh.length, skipped: slugs.length - fresh.length });
});

const repeatBody = z.object({ from: planDate, weeks: z.number().int().min(1).max(EXERCISE_LIMITS.maxRepeatWeeks) });

/** Copia a semana (segunda a domingo) de `from` para as `weeks` semanas seguintes, sem repetir nem passar o limite do dia. */
planRoutes.post("/repeat", async (c) => {
  const parsed = repeatBody.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "invalid" }, 400);
  const { db, userId } = c.var;
  const start = weekStart(parsed.data.from);
  const source = await db
    .select()
    .from(exercisePlan)
    .where(and(eq(exercisePlan.userId, userId), between(exercisePlan.date, start, addDays(start, 6))));
  if (source.length === 0) return c.json({ added: 0 });
  const lastDay = addDays(start, 7 * parsed.data.weeks + 6);
  const target = await db
    .select({ date: exercisePlan.date, slug: exercisePlan.slug })
    .from(exercisePlan)
    .where(and(eq(exercisePlan.userId, userId), between(exercisePlan.date, addDays(start, 7), lastDay)));
  const taken = new Set(target.map((t) => `${t.date}|${t.slug}`));
  const perDay = new Map<string, number>();
  for (const t of target) perDay.set(t.date, (perDay.get(t.date) ?? 0) + 1);
  const rows: { userId: string; date: string; slug: string }[] = [];
  for (let w = 1; w <= parsed.data.weeks; w++) {
    for (const s of source) {
      const date = addDays(s.date, 7 * w);
      if (!inReach(date) || taken.has(`${date}|${s.slug}`)) continue;
      const n = perDay.get(date) ?? 0;
      if (n >= EXERCISE_LIMITS.maxPerDay) continue;
      perDay.set(date, n + 1);
      taken.add(`${date}|${s.slug}`);
      rows.push({ userId, date, slug: s.slug });
    }
  }
  if (rows.length) await db.insert(exercisePlan).values(rows).onConflictDoNothing();
  return c.json({ added: rows.length });
});

planRoutes.patch("/:id", async (c) => {
  const id = Number(c.req.param("id"));
  const parsed = z.object({ done: z.boolean() }).safeParse(await c.req.json().catch(() => null));
  if (!Number.isInteger(id) || !parsed.success) return c.json({ error: "invalid" }, 400);
  const { db, userId } = c.var;
  const [row] = await db
    .update(exercisePlan)
    .set({ done: parsed.data.done })
    .where(and(eq(exercisePlan.id, id), eq(exercisePlan.userId, userId)))
    .returning();
  return row ? c.json(toItem(row)) : c.json({ error: "not_found" }, 404);
});

planRoutes.delete("/:id", async (c) => {
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id)) return c.json({ error: "invalid" }, 400);
  const { db, userId } = c.var;
  const gone = await db.delete(exercisePlan).where(and(eq(exercisePlan.id, id), eq(exercisePlan.userId, userId))).returning({ id: exercisePlan.id });
  return gone.length ? c.json({ ok: true }) : c.json({ error: "not_found" }, 404);
});

// ---------- Imagem e vídeo (públicos, iguais para toda a gente) ----------

export const exerciseMedia = new Hono<AppEnv>();
// A app vive noutro endereço e mostra a imagem/vídeo com <img>/<video>: sem isto o browser bloqueia-os.
exerciseMedia.use("*", async (c, next) => {
  await next();
  c.header("Cross-Origin-Resource-Policy", "cross-origin");
});

/** Só o formato do slug: o ficheiro no R2 diz se existe (sem ir à base de dados a cada imagem). */
const slugParam = (s: string) => (EXERCISE_SLUG.test(s) ? { slug: s } : null);

/** Imagem principal (/image) e as extra (/image2 ... /image5). */
exerciseMedia.get("/:slug/:slot{image[2-5]?}", async (c) => {
  const def = slugParam(c.req.param("slug"));
  if (!def) return c.json({ error: "not_found" }, 404);
  for (const key of mediaKeys("exercises", def.slug, c.req.param("slot"))) {
    const file = await c.var.photos.get(key);
    if (file) return new Response(file.body as BodyInit, { headers: { "Content-Type": file.type, "Cache-Control": "public, max-age=86400" } });
  }
  return c.json({ error: "not_found" }, 404);
});

/** "bytes=100-" ou "bytes=100-199" (um só intervalo; o resto responde com o vídeo todo). */
function parseRange(header: string | undefined): { offset: number; length?: number } | null {
  const m = /^bytes=(\d+)-(\d*)$/.exec(header ?? "");
  if (!m) return null;
  const offset = Number(m[1]);
  const end = m[2] ? Number(m[2]) : null;
  if (end !== null && end < offset) return null;
  return { offset, length: end === null ? undefined : end - offset + 1 };
}

exerciseMedia.get("/:slug/video", async (c) => {
  const def = slugParam(c.req.param("slug"));
  if (!def) return c.json({ error: "not_found" }, 404);
  const range = parseRange(c.req.header("Range"));
  for (const ext of ["mp4", "webm"]) {
    const file = await c.var.photos.get(`exercises/${def.slug}.${ext}`, range ?? undefined);
    if (!file) continue;
    const headers: Record<string, string> = { "Content-Type": file.type, "Accept-Ranges": "bytes", "Cache-Control": "public, max-age=86400" };
    if (range && file.range && file.size !== undefined) {
      headers["Content-Range"] = `bytes ${file.range.offset}-${file.range.offset + file.range.length - 1}/${file.size}`;
      headers["Content-Length"] = String(file.range.length);
      return new Response(file.body as BodyInit, { status: 206, headers });
    }
    if (file.size !== undefined) headers["Content-Length"] = String(file.size);
    return new Response(file.body as BodyInit, { headers });
  }
  return c.json({ error: "not_found" }, 404);
});
