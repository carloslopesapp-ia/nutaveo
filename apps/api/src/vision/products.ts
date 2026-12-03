/**
 * Módulo 4: a IA nos produtos do supermercado (mesmo adaptador do Módulo 3).
 *
 * Três trabalhos, cada um com a sua "pergunta" à IA:
 * - fresh:  foto de um fresco → o que é (para procurar na tabela oficial) + estimativa de reserva.
 * - label:  foto do rótulo → tabela nutricional por 100 g, ingredientes, alergénios, aditivos.
 * - expiry: foto da data → data e tipo ("consumir até" ou "de preferência antes de").
 *
 * Regra RGPD: só entra a foto e o idioma. Nunca nome, email, doenças ou alergias.
 */
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { localeNames, type Locale } from "@nutaveo/i18n";
import { allergens, expiryKinds, isIsoDate, nutrientKeys, type Allergen, type ExpiryKind, type Nutrients, type PhotoType } from "@nutaveo/domain";

type Photo = { bytes: Uint8Array; type: PhotoType };

export type FreshAnalysis = {
  isFood: boolean;
  /** Nome comum no idioma da pessoa (ex.: "Sardinha"). */
  name: string;
  /** Termos em inglês e no idioma local para procurar na tabela (ex.: ["sardine raw", "sardinha crua"]). */
  searchTerms: string[];
  isDrink: boolean;
  /** Estimativa por 100 g, usada só quando a tabela não tem o alimento. */
  estimatePer100g: Nutrients;
  allergens: Allergen[];
  confidence: "low" | "medium" | "high";
};

export type LabelAnalysis = {
  isProduct: boolean;
  name: string;
  brand: string | null;
  isDrink: boolean;
  /** null quando a tabela nutricional não está visível na foto. */
  per100g: Nutrients | null;
  ingredients: string | null;
  allergens: Allergen[];
  /** Códigos E vistos nos ingredientes (ex.: "E330"). */
  additives: string[];
  barcode: string | null;
};

export type ExpiryAnalysis = { found: boolean; date: string | null; kind: ExpiryKind };

export type ProductVision = {
  model: string;
  fresh(photo: Photo, locale: Locale): Promise<FreshAnalysis>;
  label(photo: Photo, locale: Locale): Promise<LabelAnalysis>;
  /** `today` ajuda a ler datas sem ano (ex.: "14 DEZ"). */
  expiry(photo: Photo, today: string): Promise<ExpiryAnalysis>;
};

// ---------- Formatos (validados antes de entrar na base de dados) ----------

const num = z.number().finite().min(0).max(100000);
const nutrients = z.object(Object.fromEntries(nutrientKeys.map((k) => [k, num])) as Record<(typeof nutrientKeys)[number], typeof num>);
const allergenList = z.array(z.enum(allergens)).max(14).transform((a) => [...new Set(a)]);

const freshSchema = z.object({
  isFood: z.boolean(),
  name: z.string().max(80),
  searchTerms: z.array(z.string().min(1).max(80)).max(6),
  isDrink: z.boolean(),
  estimatePer100g: nutrients,
  allergens: allergenList,
  confidence: z.enum(["low", "medium", "high"]),
});

const labelSchema = z.object({
  isProduct: z.boolean(),
  name: z.string().max(120),
  brand: z.string().max(80).nullable(),
  isDrink: z.boolean(),
  hasNutritionTable: z.boolean(),
  per100g: nutrients,
  ingredients: z.string().max(4000).nullable(),
  allergens: allergenList,
  additives: z.array(z.string().max(12)).max(60),
  barcode: z.string().max(20).nullable(),
});

const expirySchema = z.object({ found: z.boolean(), date: z.string().max(10).nullable(), kind: z.enum(expiryKinds) });

export const parseFresh = (v: unknown): FreshAnalysis => {
  const a = freshSchema.parse(v);
  return { ...a, isFood: a.isFood && a.name.trim().length > 0, name: a.name.trim() };
};
export const parseLabel = (v: unknown): LabelAnalysis => {
  const a = labelSchema.parse(v);
  const barcode = a.barcode?.replace(/\D/g, "") ?? "";
  return {
    isProduct: a.isProduct && a.name.trim().length > 0,
    name: a.name.trim(),
    brand: a.brand?.trim() || null,
    isDrink: a.isDrink,
    per100g: a.hasNutritionTable ? a.per100g : null,
    ingredients: a.ingredients?.trim() || null,
    allergens: a.allergens,
    additives: a.additives,
    barcode: /^\d{8,14}$/.test(barcode) ? barcode : null,
  };
};
export const parseExpiry = (v: unknown): ExpiryAnalysis => {
  const a = expirySchema.parse(v);
  const ok = a.found && a.date !== null && isIsoDate(a.date);
  return { found: ok, date: ok ? a.date : null, kind: a.kind };
};

const nutrientsJson = {
  type: "object",
  additionalProperties: false,
  required: [...nutrientKeys],
  properties: Object.fromEntries(nutrientKeys.map((k) => [k, { type: "number" }])),
};
const allergensJson = { type: "array", items: { type: "string", enum: [...allergens] } };
const obj = (properties: Record<string, unknown>) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });
const nullableString = { anyOf: [{ type: "string" }, { type: "null" }] };

export const freshJsonSchema = obj({
  isFood: { type: "boolean" },
  name: { type: "string" },
  searchTerms: { type: "array", items: { type: "string" } },
  isDrink: { type: "boolean" },
  estimatePer100g: nutrientsJson,
  allergens: allergensJson,
  confidence: { type: "string", enum: ["low", "medium", "high"] },
});
export const labelJsonSchema = obj({
  isProduct: { type: "boolean" },
  name: { type: "string" },
  brand: nullableString,
  isDrink: { type: "boolean" },
  hasNutritionTable: { type: "boolean" },
  per100g: nutrientsJson,
  ingredients: nullableString,
  allergens: allergensJson,
  additives: { type: "array", items: { type: "string" } },
  barcode: nullableString,
});
export const expiryJsonSchema = obj({ found: { type: "boolean" }, date: nullableString, kind: { type: "string", enum: [...expiryKinds] } });

// ---------- Claude ----------

// Textos fixos (sem datas nem ids) para a cache de prompts funcionar.
const FRESH = `You are the fresh-food recognition step of Nutaveo, a food-education app used in supermarkets.
You receive one photo of a fresh product (fish, meat, seafood, vegetable, fruit, egg, bread from the counter...).
- isFood = false if the photo is not a fresh food (packaged products with a label, people, documents, screens). Then return empty values.
- name: short common name in the user's language (e.g. "Sardinha", "Carapau", "Peito de frango", "Tomate").
- searchTerms: 2 to 4 short phrases to find this food in official food-composition tables: first in English as tables name it (e.g. "sardines, raw", "horse mackerel, raw", "chicken breast, raw"), then in the user's language. Assume raw unless clearly cooked.
- estimatePer100g: typical nutrients per 100 g edible portion, raw, from standard tables (EFSA, USDA, national). saltG is salt (sodium x 2.5).
- allergens: EU-14 allergens this food is (e.g. fish, crustaceans, molluscs, eggs).
- Never give medical advice. Return only the data.`;

const LABEL = `You read packaged-food labels for Nutaveo, a food-education app.
You receive one photo of a product package (front, back, nutrition table or ingredients).
- isProduct = false if it is not a food or drink package.
- name: product name as printed; brand if visible.
- isDrink: true for drinks (values per 100 ml).
- hasNutritionTable: true only if the nutrition table is readable. Then per100g holds the "per 100 g / 100 ml" column exactly as printed (salt in g; if only sodium is printed, salt = sodium x 2.5; minerals in mg, 0 if not printed). If not readable, fill per100g with zeros.
- ingredients: the ingredients list as printed, or null.
- allergens: EU-14 allergens declared (usually in bold) or in "may contain".
- additives: every E-number in the ingredients, normalised like "E330", "E150d". If an additive is written by name (e.g. "citric acid", "ácido cítrico"), give its E-number too.
- barcode: the EAN/UPC digits if printed under a visible barcode, else null.
Return only the data.`;

const EXPIRY = `You read expiry dates on food packages for Nutaveo.
You receive one photo and today's date.
- date: the expiry date in ISO format YYYY-MM-DD. If only month and year are printed, use the last day of that month. If no year, pick the next occurrence after today.
- kind: "use_by" for "use by / consumir até / consumir hasta / válido até"; "best_before" for "best before / consumir de preferência antes de / consumir preferentemente antes del / melhor antes de". If unclear, "best_before".
- found = false if no date is readable. Lot numbers and production dates are not expiry dates.`;

async function ask(client: Anthropic, model: string, system: string, schema: object, photo: Photo, text: string, maxTokens: number): Promise<unknown> {
  const response = await client.beta.messages.create({
    model,
    max_tokens: maxTokens,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema: schema as Record<string, unknown> } },
    system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: photo.type, data: toBase64(photo.bytes) } },
          { type: "text", text },
        ],
      },
    ],
  });
  if (response.stop_reason === "refusal") return null;
  if (response.stop_reason === "max_tokens") throw new Error("vision: resposta cortada");
  return JSON.parse(response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join(""));
}

/**
 * `model` lê frescos e rótulos (Sonnet 5.5, como os pratos).
 * `fastModel` lê só a data de validade (tarefa simples: Haiku 5.5 chega e custa menos).
 */
export function claudeProductVision(opts: { apiKey: string; model: string; fastModel: string }): ProductVision {
  const client = new Anthropic({ apiKey: opts.apiKey, maxRetries: 1, timeout: 45_000 });
  const lang = (locale: Locale) => `Language: ${localeNames[locale]} (${locale}).`;
  return {
    model: opts.model,
    async fresh(photo, locale) {
      const v = await ask(client, opts.model, FRESH, freshJsonSchema, photo, lang(locale), 4000);
      return v === null ? emptyFresh() : parseFresh(v);
    },
    async label(photo, locale) {
      const v = await ask(client, opts.model, LABEL, labelJsonSchema, photo, lang(locale), 8000);
      return v === null ? emptyLabel() : parseLabel(v);
    },
    async expiry(photo, today) {
      const v = await ask(client, opts.fastModel, EXPIRY, expiryJsonSchema, photo, `Today: ${today}.`, 1000);
      return v === null ? { found: false, date: null, kind: "best_before" } : parseExpiry(v);
    },
  };
}

const zeros = (): Nutrients => Object.fromEntries(nutrientKeys.map((k) => [k, 0])) as Nutrients;
const emptyFresh = (): FreshAnalysis => ({ isFood: false, name: "", searchTerms: [], isDrink: false, estimatePer100g: zeros(), allergens: [], confidence: "low" });
const emptyLabel = (): LabelAnalysis => ({ isProduct: false, name: "", brand: null, isDrink: false, per100g: null, ingredients: null, allergens: [], additives: [], barcode: null });

function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

// ---------- Simulada (testes e computador) ----------

export const sampleSardine: FreshAnalysis = {
  isFood: true,
  name: "Sardinha",
  searchTerms: ["sardines, raw", "sardinha crua"],
  isDrink: false,
  estimatePer100g: { energyKcal: 167, proteinG: 20, carbsG: 0, sugarsG: 0, fatG: 9.6, saturatedFatG: 2.6, fiberG: 0, saltG: 0.3, calciumMg: 85, ironMg: 1.5, potassiumMg: 380, magnesiumMg: 33 },
  allergens: ["fish"],
  confidence: "high",
};

export const sampleLabel: LabelAnalysis = {
  isProduct: true,
  name: "Bolachas de chocolate",
  brand: "Marca Exemplo",
  isDrink: false,
  per100g: { energyKcal: 480, proteinG: 6, carbsG: 65, sugarsG: 30, fatG: 21, saturatedFatG: 9, fiberG: 3, saltG: 0.8, calciumMg: 0, ironMg: 0, potassiumMg: 0, magnesiumMg: 0 },
  ingredients: "Farinha de trigo, açúcar, óleo de palma, cacau 5%, levedante (E500), emulsionante (lecitina de soja E322), sal, corante E150d.",
  allergens: ["gluten", "soy"],
  additives: ["E500", "E322", "E150d"],
  barcode: null,
};

export function fakeProductVision(over: Partial<{ fresh: () => FreshAnalysis; label: () => LabelAnalysis; expiry: () => ExpiryAnalysis }> = {}): ProductVision & { calls: number } {
  const v = {
    model: "fake",
    calls: 0,
    async fresh() {
      v.calls++;
      return (over.fresh ?? (() => sampleSardine))();
    },
    async label() {
      v.calls++;
      return (over.label ?? (() => sampleLabel))();
    },
    async expiry() {
      v.calls++;
      return (over.expiry ?? (() => ({ found: true, date: "2026-12-14", kind: "best_before" as const })))();
    },
  };
  return v;
}
