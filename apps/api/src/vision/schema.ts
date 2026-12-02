/**
 * Formato que a IA tem de devolver (validado aqui antes de entrar na base de dados).
 * Uma resposta fora do formato conta como falha: não gasta leitura da demo.
 */
import { z } from "zod";
import { allergens, foodTags, nutrientKeys, type PlateAnalysis } from "@nutaveo/domain";

const num = z.number().finite().min(0).max(100000);
const nutrients = z.object(Object.fromEntries(nutrientKeys.map((k) => [k, num])) as Record<(typeof nutrientKeys)[number], typeof num>);

export const plateAnalysisSchema = z.object({
  isFood: z.boolean(),
  confidence: z.enum(["low", "medium", "high"]),
  foods: z
    .array(
      z.object({
        name: z.string().min(1).max(80),
        grams: z.number().finite().min(1).max(3000),
        nutrients,
        allergens: z.array(z.enum(allergens)).max(14),
        tags: z.array(z.enum(foodTags)).max(12),
      }),
    )
    .max(20),
});

export function parseAnalysis(value: unknown): PlateAnalysis {
  const a = plateAnalysisSchema.parse(value);
  return {
    isFood: a.isFood && a.foods.length > 0,
    confidence: a.confidence,
    foods: a.foods.map((f) => ({ ...f, allergens: [...new Set(f.allergens)], tags: [...new Set(f.tags)] })),
  };
}

/** O mesmo formato em JSON Schema, para a IA (structured outputs). */
export const plateJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["isFood", "confidence", "foods"],
  properties: {
    isFood: { type: "boolean" },
    confidence: { type: "string", enum: ["low", "medium", "high"] },
    foods: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "grams", "nutrients", "allergens", "tags"],
        properties: {
          name: { type: "string" },
          grams: { type: "number" },
          nutrients: {
            type: "object",
            additionalProperties: false,
            required: [...nutrientKeys],
            properties: Object.fromEntries(nutrientKeys.map((k) => [k, { type: "number" }])),
          },
          allergens: { type: "array", items: { type: "string", enum: [...allergens] } },
          tags: { type: "array", items: { type: "string", enum: [...foodTags] } },
        },
      },
    },
  },
} as const;
