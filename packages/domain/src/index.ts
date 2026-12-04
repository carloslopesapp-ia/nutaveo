/**
 * Regras e listas partilhadas entre a API e a app (perfil, saúde, consentimentos).
 * Os nomes visíveis de cada valor estão em @nutaveo/i18n.
 */

/** Idade mínima para criar conta (RGPD, dados de saúde). */
export const MIN_AGE = 16;

/** Versão atual dos textos legais. Mudar a data obriga a aceitar de novo. */
export const CONSENT_VERSIONS = {
  terms: "2026-12-02",
  health_data: "2026-12-02",
  marketing: "2026-12-02",
} as const;
export type ConsentType = keyof typeof CONSENT_VERSIONS;
export const consentTypes = Object.keys(CONSENT_VERSIONS) as ConsentType[];

export * from "./markets";
import type { Country } from "./markets";

export const sexes = ["female", "male", "unspecified"] as const;
export const activityLevels = ["sedentary", "light", "moderate", "active", "very_active"] as const;
export const diets = ["omnivore", "pescatarian", "vegetarian", "vegan"] as const;

/** Condições de saúde que mudam os conselhos da app. */
export const healthConditions = [
  "diabetes_type1",
  "diabetes_type2",
  "diabetes_gestational",
  "prediabetes",
  "hypertension",
  "high_cholesterol",
  "celiac_disease",
  "lactose_intolerance",
] as const;
export type HealthCondition = (typeof healthConditions)[number];

/** Os 14 alergénios de declaração obrigatória na UE (Reg. 1169/2011). */
export const allergens = [
  "gluten",
  "crustaceans",
  "eggs",
  "fish",
  "peanuts",
  "soy",
  "milk",
  "tree_nuts",
  "celery",
  "mustard",
  "sesame",
  "sulphites",
  "lupin",
  "molluscs",
] as const;
export type Allergen = (typeof allergens)[number];

export type HealthData = { conditions: HealthCondition[]; allergies: Allergen[] };

export type Profile = {
  displayName: string | null;
  birthYear: number | null;
  sex: (typeof sexes)[number] | null;
  country: Country | null;
  heightCm: number | null;
  weightKg: number | null;
  activityLevel: (typeof activityLevels)[number] | null;
  diet: (typeof diets)[number] | null;
};

export type ConsentState = Record<ConsentType, { granted: boolean; version: string | null; current: boolean }>;

/** Resposta de GET /me: tudo o que a app precisa para decidir o ecrã seguinte. */
export type MeResponse = {
  user: { id: string; name: string; email: string; emailVerified: boolean; locale: string };
  /** País do perfil (mercado: preço, moeda, medidas). null até preencher o perfil. */
  country: Country | null;
  consents: ConsentState;
  /** true quando os Termos (versão atual) foram aceites. */
  termsAccepted: boolean;
  profileComplete: boolean;
};

/** Idade aproximada a partir do ano (pode ter mais 1 ano se já fez anos este ano). */
export function ageFromBirthYear(birthYear: number, now = new Date()): number {
  return now.getUTCFullYear() - birthYear;
}
export * from "./billing";
export * from "./plates";
export * from "./supermarket";
export * from "./hazards";
export * from "./ecodes";
export * from "./tips";
export * from "./recipes";
export * from "./foodGroups";
export * from "./dictionary";
export * from "./diabetes";
export * from "./exercises";
export * from "./waste";
export * from "./admin";
export * from "./recipeBuilder";
