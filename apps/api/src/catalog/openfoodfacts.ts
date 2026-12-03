/**
 * Módulo 4: produtos embalados pelo código de barras, via Open Food Facts.
 *
 * Licença: ODbL (dados), DbCL (conteúdo). Obriga a citar a fonte ("Dados: Open Food Facts")
 * e, se juntássemos os dados deles numa base nossa, essa base teria de ser aberta também.
 * Por isso perguntamos no momento e guardamos só a leitura de cada pessoa.
 * Só sai daqui o código de barras: nenhum dado pessoal.
 * Limite deles: 15 pedidos por minuto por IP; pedem um User-Agent que identifique a app.
 */
import { allergens, nutrientKeys, type Allergen, type Nutrients } from "@nutaveo/domain";

export type CatalogProduct = {
  barcode: string;
  name: string;
  brand: string | null;
  quantity: string | null;
  isDrink: boolean;
  /** null quando o Open Food Facts não tem a tabela nutricional por 100 g. */
  per100g: Nutrients | null;
  ingredients: string | null;
  allergens: Allergen[];
  additives: string[];
  nutriScore: string | null;
};

/** Adaptador (como os pagamentos e a IA): trocar de catálogo não mexe no resto. */
export type ProductCatalog = { lookup(barcode: string, lang: string): Promise<CatalogProduct | null> };

const USER_AGENT = "Nutaveo/1.0 (+https://nutaveo.com)";
const FIELDS = [
  "code", "product_name", "brands", "quantity", "nutriments", "nutrition_data_per", "ingredients_text",
  "allergens_tags", "additives_tags", "nutriscore_grade", "categories_tags", "lang",
];

const offAllergens: Record<string, Allergen> = {
  "en:gluten": "gluten", "en:crustaceans": "crustaceans", "en:eggs": "eggs", "en:fish": "fish", "en:peanuts": "peanuts",
  "en:soybeans": "soy", "en:milk": "milk", "en:nuts": "tree_nuts", "en:celery": "celery", "en:mustard": "mustard",
  "en:sesame-seeds": "sesame", "en:sulphur-dioxide-and-sulphites": "sulphites", "en:lupin": "lupin", "en:molluscs": "molluscs",
};

/** Nome do campo no Open Food Facts e multiplicador (minerais vêm em gramas). */
const offNutrients: Record<(typeof nutrientKeys)[number], [string, number]> = {
  energyKcal: ["energy-kcal_100g", 1], proteinG: ["proteins_100g", 1], carbsG: ["carbohydrates_100g", 1], sugarsG: ["sugars_100g", 1],
  fatG: ["fat_100g", 1], saturatedFatG: ["saturated-fat_100g", 1], fiberG: ["fiber_100g", 1], saltG: ["salt_100g", 1],
  calciumMg: ["calcium_100g", 1000], ironMg: ["iron_100g", 1000], potassiumMg: ["potassium_100g", 1000], magnesiumMg: ["magnesium_100g", 1000],
};

const round = (n: number) => Math.round(n * 100) / 100;

/** Converte a resposta do Open Food Facts (exportada para testes). */
export function fromOff(barcode: string, p: Record<string, unknown>, lang: string): CatalogProduct | null {
  const str = (k: string) => (typeof p[k] === "string" && (p[k] as string).trim() ? (p[k] as string).trim() : null);
  const name = str(`product_name_${lang}`) ?? str("product_name");
  if (!name) return null;
  const n = (p.nutriments ?? {}) as Record<string, unknown>;
  const kcal = Number(n["energy-kcal_100g"]);
  let per100g: Nutrients | null = null;
  if (Number.isFinite(kcal) && n["energy-kcal_100g"] !== undefined) {
    per100g = Object.fromEntries(
      nutrientKeys.map((k) => {
        const [field, mult] = offNutrients[k];
        const v = Number(n[field]);
        return [k, Number.isFinite(v) && v >= 0 ? round(v * mult) : 0];
      }),
    ) as Nutrients;
  }
  const tags = (k: string) => (Array.isArray(p[k]) ? (p[k] as unknown[]).filter((x): x is string => typeof x === "string") : []);
  const cats = tags("categories_tags");
  const grade = str("nutriscore_grade");
  return {
    barcode,
    name,
    brand: str("brands")?.split(",")[0]?.trim() ?? null,
    quantity: str("quantity"),
    isDrink: cats.includes("en:beverages"),
    per100g,
    ingredients: str(`ingredients_text_${lang}`) ?? str("ingredients_text"),
    allergens: [...new Set(tags("allergens_tags").map((t) => offAllergens[t]).filter((a): a is Allergen => Boolean(a) && (allergens as readonly string[]).includes(a!)))],
    additives: tags("additives_tags").map((t) => t.replace(/^en:/, "").toUpperCase()),
    nutriScore: grade && /^[a-e]$/.test(grade) ? grade : null,
  };
}

export function openFoodFacts(fetcher: typeof fetch = fetch): ProductCatalog {
  return {
    async lookup(barcode, lang) {
      const fields = [...FIELDS, `product_name_${lang}`, `ingredients_text_${lang}`].join(",");
      const res = await fetcher(`https://world.openfoodfacts.org/api/v2/product/${barcode}.json?fields=${fields}`, {
        headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
        signal: AbortSignal.timeout(8000),
      });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`openfoodfacts ${res.status}`);
      const body = (await res.json()) as { status?: number; product?: Record<string, unknown> };
      if (body.status !== 1 || !body.product) return null;
      return fromOff(barcode, body.product, lang);
    },
  };
}

/** Catálogo em memória (testes e computador). */
export function memoryCatalog(products: CatalogProduct[] = []): ProductCatalog & { products: CatalogProduct[] } {
  return {
    products,
    async lookup(barcode) {
      return products.find((p) => p.barcode === barcode) ?? null;
    },
  };
}

/** Código de barras válido (EAN-8, UPC-A, EAN-13, GTIN-14), com dígito de controlo. */
export function isValidBarcode(code: string): boolean {
  if (!/^(\d{8}|\d{12,14})$/.test(code)) return false;
  const digits = code.split("").map(Number);
  const check = digits.pop()!;
  const sum = digits.reverse().reduce((s, d, i) => s + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

/** QR "GS1 Digital Link" (ex.: https://id.marca.com/01/05601234567890/10/LOTE) → GTIN. */
export function barcodeFromQr(text: string): string | null {
  const t = text.trim();
  if (/^\d{8,14}$/.test(t)) return t;
  const m = t.match(/\/01\/(\d{8,14})(?:[/?#]|$)/) ?? t.match(/^\(01\)(\d{14})/) ?? t.match(/^01(\d{14})/);
  if (!m) return null;
  const gtin = m[1]!;
  // GTIN-14 com zero à frente = EAN-13.
  return gtin.length === 14 && gtin.startsWith("0") ? gtin.slice(1) : gtin;
}
