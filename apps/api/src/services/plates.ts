/**
 * Regras do Módulo 3 (leitura de prato) do lado da API.
 * A IA devolve alimentos e nutrientes; o conselho é calculado aqui, com o perfil, e nunca guardado.
 */
import { and, desc, eq, gt, isNotNull, lt, sql } from "drizzle-orm";
import {
  CONSENT_VERSIONS,
  PLATE_LIMITS,
  adviseForPlate,
  sumNutrients,
  type HealthData,
  type PlateFood,
  type PlateReadingSummary,
  type PlateReadingView,
} from "@nutaveo/domain";
import type { Db } from "../db/client";
import { schema } from "../db/client";
import { decryptJson } from "../crypto";
import type { PhotoStore } from "../storage/photos";

const { plateReading, profile, healthProfile, consent } = schema;
const DAY = 24 * 60 * 60 * 1000;

/** Dados de saúde, só se o consentimento "health_data" (versão atual) estiver dado. */
export async function healthIfConsented(db: Db, healthKey: string, userId: string): Promise<HealthData | null> {
  const [last] = await db
    .select({ granted: consent.granted, version: consent.version })
    .from(consent)
    .where(and(eq(consent.userId, userId), eq(consent.type, "health_data")))
    .orderBy(desc(consent.createdAt), desc(consent.id))
    .limit(1);
  if (!last?.granted || last.version !== CONSENT_VERSIONS.health_data) return null;
  const [row] = await db.select().from(healthProfile).where(eq(healthProfile.userId, userId));
  return row ? decryptJson<HealthData>(healthKey, userId, row.ciphertext) : null;
}

/** Leituras de prato nas últimas 24 horas (limite diário dos assinantes). */
export async function platesLast24h(db: Db, userId: string, now = new Date()): Promise<number> {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(plateReading)
    .where(and(eq(plateReading.userId, userId), gt(plateReading.createdAt, new Date(now.getTime() - DAY))));
  return Number(r?.n ?? 0);
}

export async function toView(db: Db, healthKey: string, row: typeof plateReading.$inferSelect): Promise<PlateReadingView> {
  const foods = JSON.parse(row.foods) as PlateFood[];
  const confidence = row.confidence as PlateReadingView["confidence"];
  const [p] = await db.select({ diet: profile.diet }).from(profile).where(eq(profile.userId, row.userId));
  const health = await healthIfConsented(db, healthKey, row.userId);
  return {
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    foods,
    totals: sumNutrients(foods),
    confidence,
    advice: adviseForPlate({ analysis: { isFood: true, confidence, foods }, diet: p?.diet ?? null, health }),
    hasPhoto: Boolean(row.photoKey),
    usedHealthData: health !== null,
  };
}

export function toSummary(row: typeof plateReading.$inferSelect): PlateReadingSummary {
  const foods = JSON.parse(row.foods) as PlateFood[];
  return {
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    foods: foods.map((f) => f.name),
    energyKcal: Math.round(sumNutrients(foods).energyKcal),
    hasPhoto: Boolean(row.photoKey),
  };
}

/** Tarefa diária: apaga as fotos com mais de 30 dias (o texto da leitura fica). */
export async function expireOldPhotos(db: Db, photos: PhotoStore, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - PLATE_LIMITS.photoRetentionDays * DAY);
  let total = 0;
  for (;;) {
    const rows = await db
      .select({ id: plateReading.id, photoKey: plateReading.photoKey })
      .from(plateReading)
      .where(and(isNotNull(plateReading.photoKey), lt(plateReading.createdAt, cutoff)))
      .limit(500);
    if (rows.length === 0) return total;
    await photos.delete(rows.map((r) => r.photoKey!));
    for (const r of rows) await db.update(plateReading).set({ photoKey: null }).where(eq(plateReading.id, r.id));
    total += rows.length;
  }
}
