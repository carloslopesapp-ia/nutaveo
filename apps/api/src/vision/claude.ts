/** Leitura de prato com Claude (decisão do Carlos: Sonnet 5.5). O modelo muda em wrangler.jsonc (AI_MODEL). */
import Anthropic from "@anthropic-ai/sdk";
import { localeNames, type Locale } from "@nutaveo/i18n";
import type { PlateVision } from "./types";
import { parseAnalysis, plateJsonSchema } from "./schema";

// Texto fixo (sem datas nem ids) para a cache de prompts da Anthropic funcionar.
const SYSTEM = `You are the food-recognition step of Nutaveo, a food-education app.
You receive one photo. Identify each food or drink on the plate and estimate it.

Rules:
- isFood = false if the photo is not a meal, dish, snack or drink (people, documents, screens, pets, empty plates). Then return an empty foods list.
- One entry per visible food. Merge tiny garnishes into the food they sit on. Count cooking oil or sauces you can see as their own entry.
- grams: your best estimate of the edible portion on the plate, using the plate, cutlery and hands as scale.
- nutrients: estimated totals for THAT portion (not per 100 g), from standard food-composition tables (EFSA, USDA, national tables). saltG is salt, not sodium (salt = sodium x 2.5). Use 0 when negligible.
- allergens: only the EU-14 allergens that this food usually contains in this kind of dish.
- tags: only those that clearly apply.
- confidence: low when the photo is blurred, dark, partly covered, or foods are hard to tell apart.
- Write each food name in the language given by the user, short and common (e.g. "Arroz branco", "Salada de alface e tomate").
- Never give medical advice. Return only the data.`;

export function claudeVision(opts: { apiKey: string; model: string }): PlateVision {
  const client = new Anthropic({ apiKey: opts.apiKey, maxRetries: 1, timeout: 45_000 });
  return {
    model: opts.model,
    async analyze(photo, locale: Locale) {
      const response = await client.beta.messages.create({
        model: opts.model,
        max_tokens: 8000,
        // Se o modelo recusar por engano, a Anthropic tenta outro modelo na mesma chamada.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low", format: { type: "json_schema", schema: plateJsonSchema as unknown as Record<string, unknown> } },
        system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
        messages: [
          {
            role: "user",
            content: [
              { type: "image", source: { type: "base64", media_type: photo.type, data: toBase64(photo.bytes) } },
              { type: "text", text: `Language for food names: ${localeNames[locale]} (${locale}).` },
            ],
          },
        ],
      });
      if (response.stop_reason === "refusal") return { isFood: false, confidence: "low", foods: [] };
      if (response.stop_reason === "max_tokens") throw new Error("vision: resposta cortada");
      const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
      return parseAnalysis(JSON.parse(text));
    },
  };
}

function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
