/** Validação do que chega à API (nunca confiar no browser). */
import { z } from "zod";
import {
  MIN_AGE,
  activityLevels,
  allergens,
  consentTypes,
  countries,
  diets,
  healthConditions,
  sexes,
} from "@nutaveo/domain";

const thisYear = () => new Date().getUTCFullYear();

export const profileInput = z.object({
  displayName: z.string().trim().min(1).max(60).nullable(),
  birthYear: z
    .number()
    .int()
    .min(1900)
    .refine((y) => thisYear() - y >= MIN_AGE, { message: "min_age" })
    .nullable(),
  sex: z.enum(sexes).nullable(),
  country: z.enum(countries).nullable(),
  heightCm: z.number().int().min(50).max(250).nullable(),
  weightKg: z.number().min(20).max(400).nullable(),
  activityLevel: z.enum(activityLevels).nullable(),
  diet: z.enum(diets).nullable(),
});

export const healthInput = z.object({
  conditions: z.array(z.enum(healthConditions)).max(healthConditions.length),
  allergies: z.array(z.enum(allergens)).max(allergens.length),
});

export const consentInput = z.object({
  type: z.enum(consentTypes as [string, ...string[]]),
  granted: z.boolean(),
});
