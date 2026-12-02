/**
 * Módulo 3: leitura de prato.
 *
 * POST   /me/plates            foto (corpo = a imagem, Content-Type image/jpeg|png|webp) → leitura
 * GET    /me/plates            histórico (resumos, mais recentes primeiro)
 * GET    /me/plates/:id        leitura completa, com conselhos pelo perfil
 * PATCH  /me/plates/:id        corrigir gramas: { grams: number[] } pela ordem dos alimentos
 * GET    /me/plates/:id/photo  a foto (enquanto não passar o prazo)
 * DELETE /me/plates/:id        apagar uma leitura (e a foto)
 * DELETE /me/plates            apagar todo o histórico
 */
import { Hono } from "hono";
import { and, desc, eq, lt } from "drizzle-orm";
import { z } from "zod";
import { isLocale, defaultLocale } from "@nutaveo/i18n";
import { PLATE_LIMITS, photoTypes, scaleFood, type PhotoType, type PlateFood } from "@nutaveo/domain";
import type { AppEnv } from "../context";
import { schema } from "../db/client";
import { requireSession } from "../session";
import { billingState, canRead, recordReading } from "../services/billing";
import { platesLast24h, toSummary, toView } from "../services/plates";
import { photoKey } from "../storage/photos";

const { plateReading, user } = schema;

export const plates = new Hono<AppEnv>();
plates.use("*", requireSession);

plates.post("/", async (c) => {
  const { db, userId, vision, photos } = c.var;
  if (!vision) return c.json({ error: "vision_unavailable" }, 503);

  const type = (c.req.header("Content-Type") ?? "").split(";")[0]!.trim() as PhotoType;
  if (!photoTypes.includes(type)) return c.json({ error: "invalid_photo" }, 415);
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (bytes.length === 0) return c.json({ error: "invalid_photo" }, 400);
  if (bytes.length > PLATE_LIMITS.maxPhotoBytes) return c.json({ error: "photo_too_large" }, 413);

  // Porta do Módulo 1: demo ou assinatura. Assinantes têm um limite diário contra abusos.
  if (!(await canRead(db, userId, "plate"))) return c.json({ error: "demo_exhausted" }, 402);
  if ((await billingState(db, userId)).subscription.active && (await platesLast24h(db, userId)) >= PLATE_LIMITS.dailyForSubscribers) {
    return c.json({ error: "daily_limit" }, 429);
  }

  const [u] = await db.select({ locale: user.locale }).from(user).where(eq(user.id, userId));
  const locale = u && isLocale(u.locale) ? u.locale : defaultLocale;
  let analysis;
  try {
    analysis = await vision.analyze({ bytes, type }, locale);
  } catch (e) {
    console.error("leitura de prato falhou", e);
    return c.json({ error: "vision_error" }, 502);
  }
  // Não é comida: não guarda a foto e não gasta a demo.
  if (!analysis.isFood) return c.json({ error: "not_food" }, 422);

  const id = `plt_${crypto.randomUUID().replace(/-/g, "")}`;
  const key = photoKey(userId, id);
  await photos.put(key, bytes, type);
  const [row] = await db
    .insert(plateReading)
    .values({ id, userId, foods: JSON.stringify(analysis.foods), confidence: analysis.confidence, model: vision.model, photoKey: key })
    .returning();
  await recordReading(db, userId, "plate");
  return c.json(await toView(db, c.var.healthKey, row!), 201);
});

plates.get("/", async (c) => {
  const before = c.req.query("before");
  const where = before
    ? and(eq(plateReading.userId, c.var.userId), lt(plateReading.createdAt, new Date(before)))
    : eq(plateReading.userId, c.var.userId);
  const rows = await c.var.db.select().from(plateReading).where(where).orderBy(desc(plateReading.createdAt)).limit(30);
  return c.json(rows.map(toSummary));
});

async function own(c: { var: AppEnv["Variables"] }, id: string) {
  const [row] = await c.var.db
    .select()
    .from(plateReading)
    .where(and(eq(plateReading.id, id), eq(plateReading.userId, c.var.userId)));
  return row ?? null;
}

plates.get("/:id", async (c) => {
  const row = await own(c, c.req.param("id"));
  if (!row) return c.json({ error: "not_found" }, 404);
  return c.json(await toView(c.var.db, c.var.healthKey, row));
});

const gramsInput = z.object({ grams: z.array(z.number().finite().min(0).max(3000)).min(1).max(20) });

plates.patch("/:id", async (c) => {
  const row = await own(c, c.req.param("id"));
  if (!row) return c.json({ error: "not_found" }, 404);
  const parsed = gramsInput.safeParse(await c.req.json().catch(() => null));
  const foods = JSON.parse(row.foods) as PlateFood[];
  if (!parsed.success || parsed.data.grams.length !== foods.length) return c.json({ error: "invalid" }, 400);
  // Quantidade 0 = a pessoa diz que esse alimento não está no prato: sai da lista.
  const next = foods.map((f, i) => scaleFood(f, parsed.data.grams[i]!)).filter((f) => f.grams > 0);
  if (next.length === 0) return c.json({ error: "invalid" }, 400);
  const [updated] = await c.var.db
    .update(plateReading)
    .set({ foods: JSON.stringify(next) })
    .where(eq(plateReading.id, row.id))
    .returning();
  return c.json(await toView(c.var.db, c.var.healthKey, updated!));
});

plates.get("/:id/photo", async (c) => {
  const row = await own(c, c.req.param("id"));
  if (!row?.photoKey) return c.json({ error: "not_found" }, 404);
  const file = await c.var.photos.get(row.photoKey);
  if (!file) return c.json({ error: "not_found" }, 404);
  return new Response(file.body, { headers: { "Content-Type": file.type, "Cache-Control": "private, max-age=3600" } });
});

plates.delete("/:id", async (c) => {
  const row = await own(c, c.req.param("id"));
  if (!row) return c.json({ error: "not_found" }, 404);
  if (row.photoKey) await c.var.photos.delete([row.photoKey]);
  await c.var.db.delete(plateReading).where(eq(plateReading.id, row.id));
  return c.json({ ok: true });
});

plates.delete("/", async (c) => {
  // Só as fotos dos pratos (as do supermercado e dos interesses ficam).
  const rows = await c.var.db.select({ photoKey: plateReading.photoKey }).from(plateReading).where(eq(plateReading.userId, c.var.userId));
  const keys = rows.flatMap((r) => (r.photoKey ? [r.photoKey] : []));
  if (keys.length) await c.var.photos.delete(keys);
  await c.var.db.delete(plateReading).where(eq(plateReading.userId, c.var.userId));
  return c.json({ ok: true });
});
