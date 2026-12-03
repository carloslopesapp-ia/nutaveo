/**
 * Regras do Módulo 4 (supermercado) do lado da API.
 * Os conselhos calculam-se ao mostrar (dependem dos dados de saúde) e nunca se guardam.
 */
import { and, eq, gt, inArray, isNotNull, lt, or, sql, ilike } from "drizzle-orm";
import {
  PRODUCT_LIMITS,
  trafficLights,
  type Allergen,
  type ExpiryKind,
  type FoodCompositionEntry,
  type FoodTableSource,
  type Nutrients,
  type NutritionSource,
  type PartialNutrients,
  type ProductKind,
  type ProductReadingSummary,
  type ProductReadingView,
} from "@nutaveo/domain";
import { additivesFor, adviseForProduct } from "@nutaveo/domain/additives";
import type { Db } from "../db/client";
import { schema } from "../db/client";
import type { PhotoStore } from "../storage/photos";
import { healthIfConsented } from "./plates";

const { productReading, foodComposition, profile } = schema;
const DAY = 24 * 60 * 60 * 1000;

export async function productsLast24h(db: Db, userId: string, now = new Date()): Promise<number> {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(productReading)
    .where(and(eq(productReading.userId, userId), gt(productReading.createdAt, new Date(now.getTime() - DAY))));
  return Number(r?.n ?? 0);
}

type Row = typeof productReading.$inferSelect;

export async function toProductView(db: Db, healthKey: string, row: Row): Promise<ProductReadingView> {
  const per100 = JSON.parse(row.per100g) as Nutrients;
  const allergens = JSON.parse(row.allergens) as Allergen[];
  const codes = JSON.parse(row.additives) as string[];
  const [p] = await db.select({ diet: profile.diet }).from(profile).where(eq(profile.userId, row.userId));
  const diet = p?.diet ?? null;
  const health = await healthIfConsented(db, healthKey, row.userId);
  return {
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    kind: row.kind as ProductKind,
    name: row.name,
    brand: row.brand,
    barcode: row.barcode,
    detail: row.detail,
    isDrink: row.isDrink,
    source: row.source as NutritionSource,
    foodCode: row.foodCode,
    per100,
    lights: trafficLights(per100, row.isDrink),
    ingredients: row.ingredients,
    allergens,
    additives: additivesFor(codes, diet, health),
    nutriScore: row.nutriScore,
    expiry: row.expiryDate ? { date: row.expiryDate, kind: (row.expiryKind ?? "best_before") as ExpiryKind } : null,
    advice: adviseForProduct({ per100, isDrink: row.isDrink, allergens, additives: codes, diet, health }),
    hasPhoto: Boolean(row.photoKey),
    usedHealthData: health !== null,
  };
}

export function toProductSummary(row: Row): ProductReadingSummary {
  return {
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    kind: row.kind as ProductKind,
    name: row.name,
    brand: row.brand,
    energyKcal: Math.round((JSON.parse(row.per100g) as Nutrients).energyKcal),
    hasPhoto: Boolean(row.photoKey),
  };
}

// ---------- Tabelas de composição (frescos) ----------

const words = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1);

/** Palavras que ajudam a escolher a versão crua/simples (é o que está na banca). */
const preferRaw = /\b(raw|cru|crua|crudo|cruda|fresh|fresco|fresca)\b/i;
const avoid = /\b(canned|fried|dried|smoked|frito|frita|enlatad|conserva|seco|fumad|ahumad|salted|pickled)\b/i;

/**
 * Procura um alimento nas tabelas autorizadas, pela ordem dada (tabela do país primeiro).
 * Pontuação simples: palavras em comum, bónus para "cru", castigo para "frito/enlatado".
 */
export async function searchFoods(db: Db, sources: FoodTableSource[], terms: string[], limit = 8): Promise<FoodCompositionEntry[]> {
  if (sources.length === 0) return [];
  const termWords = terms.map(words).filter((w) => w.length);
  const firstWords = [...new Set(termWords.map((w) => w[0]!.replace(/s$/, "")))].slice(0, 6);
  if (firstWords.length === 0) return [];
  const rows = await db
    .select()
    .from(foodComposition)
    .where(and(inArray(foodComposition.source, sources), or(...firstWords.map((w) => ilike(foodComposition.name, `%${w.replace(/[%_\\]/g, "")}%`)))))
    .limit(400);
  const scored = rows.map((r) => {
    const nameWords = new Set(words(r.name).map((w) => w.replace(/s$/, "")));
    let best = 0;
    for (const tw of termWords) {
      const hit = tw.filter((w) => nameWords.has(w.replace(/s$/, ""))).length;
      best = Math.max(best, hit / tw.length - (nameWords.size - hit) * 0.03);
    }
    if (preferRaw.test(r.name)) best += 0.15;
    if (avoid.test(r.name)) best -= 0.2;
    // Tabela do país primeiro: nomes locais costumam ser mais longos ("Sardinha meio gorda crua").
    best -= sources.indexOf(r.source as FoodTableSource) * 0.15;
    return { r, score: best };
  });
  return scored
    .filter((s) => s.score > 0.3)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ r }) => ({ source: r.source as FoodTableSource, code: r.code, name: r.name, per100g: JSON.parse(r.per100g) as PartialNutrients }));
}

export async function getFood(db: Db, source: string, code: string): Promise<FoodCompositionEntry | null> {
  const [r] = await db.select().from(foodComposition).where(and(eq(foodComposition.source, source), eq(foodComposition.code, code)));
  return r ? { source: r.source as FoodTableSource, code: r.code, name: r.name, per100g: JSON.parse(r.per100g) as PartialNutrients } : null;
}

/** Tarefa diária: apaga as fotos das leituras de produtos com mais de 30 dias (as dos interesses ficam). */
export async function expireOldProductPhotos(db: Db, photos: PhotoStore, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - PRODUCT_LIMITS.photoRetentionDays * DAY);
  let total = 0;
  for (;;) {
    const rows = await db
      .select({ id: productReading.id, photoKey: productReading.photoKey })
      .from(productReading)
      .where(and(isNotNull(productReading.photoKey), lt(productReading.createdAt, cutoff)))
      .limit(500);
    if (rows.length === 0) return total;
    await photos.delete(rows.map((r) => r.photoKey!));
    for (const r of rows) await db.update(productReading).set({ photoKey: null }).where(eq(productReading.id, r.id));
    total += rows.length;
  }
}
