/**
 * Módulo 4: aditivos (base do Carlos: 133 aditivos, textos em pt-PT) e conselhos de um produto.
 * Fica fora do index para não pesar na app: só a API importa "@nutaveo/domain/additives".
 */
import type { Allergen, HealthCondition, Profile } from "./index";
import type { Nutrients } from "./plates";
import {
  trafficKeys,
  trafficLights,
  type AdditiveFunction,
  type ProductAdditive,
  type ProductAdvice,
  type ProductAdviceCode,
} from "./supermarket";
import additivesFile from "./data/additives.pt-PT.json";

type RawAdditive = (typeof additivesFile)["aditivos"][number];

/** Grupos de "quem deve ter cuidado", para cruzar com o perfil. */
export const additiveGroups = ["children", "pregnancy", "babies", "asthma", "allergy", "kidney", "heart", "hypertension", "gut", "pku", "gout", "thyroid", "vegan", "vegetarian", "sulphites"] as const;
export type AdditiveGroup = (typeof additiveGroups)[number];

export type Additive = {
  /** Código como está na base (ex.: "E150a-d", "E330"). */
  code: string;
  /** Nome (pt-PT; traduções na sessão dos aditivos, Módulo 11). */
  name: string;
  functions: AdditiveFunction[];
  /** Tem alguém que deve ter cuidado? (base: "quem deve evitar" diferente de "sem restrições"). */
  caution: boolean;
  /** Proibido na UE (pode aparecer em produtos importados). */
  bannedEU: boolean;
  groups: AdditiveGroup[];
  /** Pode ser de origem animal: "no" = não é vegano/vegetariano, "maybe" = depende. */
  vegan: "yes" | "no" | "maybe";
  vegetarian: "yes" | "no" | "maybe";
  /** Alergénios da UE que pode conter. */
  allergens: Allergen[];
  /** Textos originais (pt-PT). */
  text: { function: string; whoShouldAvoid: string; adverseEffects: string; status: string };
};

const functionWords: [RegExp, AdditiveFunction][] = [
  [/^corante/i, "colour"], [/^conservante/i, "preservative"], [/^espessante/i, "thickener"], [/^regulador$|regulador de acidez/i, "acidity_regulator"],
  [/^edulcorante/i, "sweetener"], [/^antioxidante/i, "antioxidant"], [/^realçador/i, "flavour_enhancer"], [/^emulsionante/i, "emulsifier"],
  [/^antiaglomerante/i, "anticaking"], [/^glaceante/i, "glazing"], [/estabilizador de cor/i, "colour_stabiliser"], [/^humectante/i, "humectant"],
  [/^levedante/i, "raising"], [/^estabilizador$/i, "stabiliser"], [/^gelificante/i, "gelling"], [/^firmador/i, "firming"], [/substituto sal/i, "salt_substitute"],
  [/^antiespumante/i, "antifoaming"], [/farinha/i, "flour_treatment"], [/^espumante/i, "foaming"], [/^fibra/i, "fibre"], [/^suporte/i, "carrier"], [/^quelante/i, "chelating"],
];

function parseFunctions(categoria: string): AdditiveFunction[] {
  const out = new Set<AdditiveFunction>();
  for (const part of categoria.split("/").map((s) => s.trim())) {
    for (const [re, f] of functionWords) if (re.test(part)) out.add(f);
  }
  return [...out];
}

const groupWords: [RegExp, AdditiveGroup][] = [
  [/crianças/i, "children"], [/grávidas/i, "pregnancy"], [/bebés|lactentes/i, "babies"], [/asmátic/i, "asthma"], [/alérgic|alergia/i, "allergy"],
  [/renai|renal/i, "kidney"], [/cardí|cardiovascular/i, "heart"], [/hipertens|sem sal/i, "hypertension"], [/intestin/i, "gut"],
  [/fenilceton/i, "pku"], [/gota/i, "gout"], [/tiroide/i, "thyroid"], [/vegan/i, "vegan"], [/vegetarian/i, "vegetarian"], [/sulfito/i, "sulphites"],
];

const yesNo = (v: string): "yes" | "no" | "maybe" => (/^sim/i.test(v) ? "yes" : /^não/i.test(v) ? "no" : "maybe");

function parseAllergens(a: RawAdditive): Allergen[] {
  const s = `${a.alergenios} ${a.quem_deve_evitar}`.toLowerCase();
  const out = new Set<Allergen>();
  if (/sulfito/.test(s)) out.add("sulphites");
  if (/ovo/.test(s)) out.add("eggs");
  if (/soja/.test(s)) out.add("soy");
  if (/leite/.test(s)) out.add("milk");
  if (/trigo/.test(s)) out.add("gluten");
  if (/peixe/.test(s)) out.add("fish");
  return [...out];
}

export const additives: Additive[] = additivesFile.aditivos.map((a) => {
  const groups = groupWords.filter(([re]) => re.test(a.quem_deve_evitar)).map(([, g]) => g);
  return {
    code: a.codigo_e,
    name: a.nome,
    functions: parseFunctions(a.categoria),
    caution: !/^(sem restrições|consumo moderado)/i.test(a.quem_deve_evitar),
    bannedEU: /proibido ue/i.test(a.estatuto),
    groups,
    vegan: yesNo(a.vegano),
    vegetarian: yesNo(a.vegetariano),
    allergens: parseAllergens(a),
    text: { function: a.funcao, whoShouldAvoid: a.quem_deve_evitar, adverseEffects: a.efeitos_adversos, status: a.estatuto },
  };
});

/** Normaliza "E 330", "e-330", "E150(d)", "en:e150d" → "E330", "E150D". */
export function normalizeECode(raw: string): string | null {
  const m = raw.toUpperCase().replace(/^EN:/, "").replace(/[\s\-()]/g, "").match(/^E(\d{3,4})([A-Z]?)(I{1,3}|IV|V)?$/);
  return m ? `E${m[1]}${m[2]}` : null;
}

/** Índice: cada código individual (E150A, E306…) aponta para a linha da base (ex.: "E150a-d", "E306-309"). */
const index = new Map<string, Additive>();
for (const a of additives) {
  const m = a.code.toUpperCase().match(/^E(\d{3,4})([A-Z]?)(?:-(\d{3,4}|[A-Z]))?$/);
  if (!m) continue;
  const [, num, letter, to] = m;
  if (to && /^[A-Z]$/.test(to)) {
    index.set(`E${num}`, a);
    for (let c = letter!.charCodeAt(0); c <= to.charCodeAt(0); c++) index.set(`E${num}${String.fromCharCode(c)}`, a);
  } else if (to) {
    for (let n = Number(num); n <= Number(to); n++) if (!index.has(`E${n}`)) index.set(`E${n}`, a);
  } else {
    index.set(`E${num}${letter}`, a);
  }
}

export function findAdditive(code: string): Additive | null {
  const c = normalizeECode(code);
  if (!c) return null;
  return index.get(c) ?? index.get(c.replace(/[A-Z]$/, "")) ?? null;
}

/** Códigos E escritos na lista de ingredientes (ex.: "conservante (E 211), corante E150d"). */
export function eCodesInText(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(/\bE\s?-?\s?(\d{3,4})\s?\(?([a-d])?\)?(?![\d])/gi)) {
    const c = normalizeECode(`E${m[1]}${m[2] ?? ""}`);
    if (c) out.add(c);
  }
  return [...out];
}

export type ProductAdviceInput = {
  per100: Nutrients;
  isDrink: boolean;
  allergens: Allergen[];
  additives: string[];
  diet: Profile["diet"];
  health: { conditions: HealthCondition[]; allergies: Allergen[] } | null;
};

/** Referências por 100 g (Reg. UE 1924/2006: "fonte de fibra" ≥ 3 g; "fonte de proteína" ≥ 12% da energia). */
const r1 = (n: number) => Math.round(n * 10) / 10;

export function additivesFor(codes: string[], diet: Profile["diet"], health: ProductAdviceInput["health"]): ProductAdditive[] {
  const seen = new Set<string>();
  const out: ProductAdditive[] = [];
  for (const raw of codes) {
    const code = normalizeECode(raw);
    if (!code || seen.has(code)) continue;
    seen.add(code);
    const a = findAdditive(code);
    out.push({
      code,
      name: a?.name ?? null,
      functions: a?.functions ?? [],
      caution: a?.caution ?? false,
      bannedEU: a?.bannedEU ?? false,
      whoShouldAvoid: a?.caution ? a.text.whoShouldAvoid : null,
      personal: a ? personalHits(a, diet, health).length > 0 : false,
    });
  }
  return out.sort((x, y) => Number(y.personal) - Number(x.personal) || Number(y.caution) - Number(x.caution) || x.code.localeCompare(y.code));
}

type Hit = { code: ProductAdviceCode; params: Record<string, string> };

function personalHits(a: Additive, diet: Profile["diet"], health: ProductAdviceInput["health"]): Hit[] {
  const hits: Hit[] = [];
  if (diet === "vegan" && a.vegan !== "yes") hits.push({ code: "additive_diet", params: { diet, maybe: a.vegan === "maybe" ? "1" : "0" } });
  else if (diet === "vegetarian" && a.vegetarian !== "yes") hits.push({ code: "additive_diet", params: { diet, maybe: a.vegetarian === "maybe" ? "1" : "0" } });
  for (const al of health?.allergies ?? []) if (a.allergens.includes(al)) hits.push({ code: "additive_allergy", params: { allergen: al } });
  if (health?.conditions.includes("hypertension") && a.groups.some((g) => g === "hypertension" || g === "heart")) hits.push({ code: "additive_hypertension", params: {} });
  return hits;
}

export function adviseForProduct({ per100, isDrink, allergens: productAllergens, additives: codes, diet, health }: ProductAdviceInput): ProductAdvice[] {
  const out: ProductAdvice[] = [];
  const conditions = new Set(health?.conditions ?? []);
  const diabetes = ["diabetes_type1", "diabetes_type2", "diabetes_gestational", "prediabetes"].some((c) => conditions.has(c as HealthCondition));
  const lights = trafficLights(per100, isDrink);

  for (const allergen of health?.allergies ?? []) if (productAllergens.includes(allergen)) out.push({ code: "allergy", level: "attention", params: { allergen } });
  if (conditions.has("celiac_disease") && !health?.allergies.includes("gluten") && productAllergens.includes("gluten")) out.push({ code: "celiac_gluten", level: "attention" });
  if (conditions.has("lactose_intolerance") && productAllergens.includes("milk")) out.push({ code: "lactose_milk", level: "attention" });

  // Aditivos que tocam à pessoa (dieta, alergias, tensão), depois os gerais.
  const seen = new Set<string>();
  for (const raw of codes) {
    const a = findAdditive(raw);
    const code = normalizeECode(raw);
    if (!a || !code || seen.has(code)) continue;
    seen.add(code);
    for (const h of personalHits(a, diet, health)) out.push({ code: h.code, level: h.code === "additive_diet" ? "info" : "attention", params: { ...h.params, additive: code } });
    if (a.bannedEU) out.push({ code: "additive_banned", level: "attention", params: { additive: code } });
  }
  const caution = [...seen].filter((c) => findAdditive(c)?.caution);
  if (caution.length) out.push({ code: "additive_caution", level: "info", params: { additives: caution.join(", ") } });

  if (diabetes) {
    if (lights.sugarsG !== "low") out.push({ code: "diabetes_sugars", level: lights.sugarsG === "high" ? "attention" : "info", params: { grams: r1(per100.sugarsG) } });
    if (per100.carbsG >= 30) out.push({ code: "diabetes_carbs", level: "info", params: { grams: r1(per100.carbsG) } });
  }
  if (conditions.has("hypertension") && lights.saltG !== "low") out.push({ code: "hypertension_salt", level: "attention", params: { grams: r1(per100.saltG) } });
  if (conditions.has("high_cholesterol") && lights.saturatedFatG !== "low") out.push({ code: "cholesterol_satfat", level: "attention", params: { grams: r1(per100.saturatedFatG) } });

  const high = trafficKeys.filter((k) => lights[k] === "high");
  if (high.length) out.push({ code: "light_high", level: "attention", params: { nutrients: high.join(",") } });
  else if (trafficKeys.every((k) => lights[k] === "low")) out.push({ code: "light_all_low", level: "good" });

  if (!isDrink && per100.fiberG >= 3) out.push({ code: "fiber_source", level: "good", params: { grams: r1(per100.fiberG) } });
  if (per100.energyKcal > 0 && (per100.proteinG * 4) / per100.energyKcal >= 0.12) out.push({ code: "protein_source", level: "good", params: { grams: r1(per100.proteinG) } });

  const order = { attention: 0, info: 1, good: 2 } as const;
  return out.map((a, i) => ({ a, i })).sort((x, y) => order[x.a.level] - order[y.a.level] || x.i - y.i).map((x) => x.a);
}

