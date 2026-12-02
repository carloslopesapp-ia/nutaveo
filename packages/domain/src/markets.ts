/**
 * Módulo 2: países (mercados).
 *
 * Cada país tem: idioma por defeito, moeda, preço anual, imposto e sistema de medidas.
 * Analogia: é a "ficha de cada loja" de uma cadeia com 5 lojas em países diferentes.
 * Mudar um preço é só mudar um número aqui (e publicar).
 *
 * Preços em cêntimos (inteiros) para evitar erros de arredondamento.
 */
export const countries = ["PT", "ES", "BR", "GB", "US"] as const;
export type Country = (typeof countries)[number];

export type Currency = "EUR" | "BRL" | "GBP" | "USD";
export type UnitSystem = "metric" | "imperial";
export type MarketLocale = "pt-PT" | "pt-BR" | "es-ES" | "en-GB" | "en-US";

export type Market = {
  country: Country;
  /** Idioma sugerido para quem está neste país. */
  locale: MarketLocale;
  currency: Currency;
  /** Preço da subscrição anual, em cêntimos, como o cliente o vê. */
  yearlyPriceMinor: number;
  /** true: o preço já inclui IVA/VAT. false: o imposto local soma-se no pagamento (EUA). */
  taxIncluded: boolean;
  /** Taxa de IVA/VAT aplicada (só informativa; a fatura é emitida pela Eupago). null quando não se aplica. */
  vatRate: number | null;
  /** Medidas do perfil (altura e peso). */
  units: UnitSystem;
  /** Regras do rótulo nutricional do país (usado nos módulos de supermercado). */
  labelRules: "eu" | "uk" | "anvisa" | "fda";
};

export const markets: Record<Country, Market> = {
  PT: { country: "PT", locale: "pt-PT", currency: "EUR", yearlyPriceMinor: 4990, taxIncluded: true, vatRate: 0.23, units: "metric", labelRules: "eu" },
  ES: { country: "ES", locale: "es-ES", currency: "EUR", yearlyPriceMinor: 4990, taxIncluded: true, vatRate: 0.21, units: "metric", labelRules: "eu" },
  BR: { country: "BR", locale: "pt-BR", currency: "BRL", yearlyPriceMinor: 14990, taxIncluded: true, vatRate: null, units: "metric", labelRules: "anvisa" },
  GB: { country: "GB", locale: "en-GB", currency: "GBP", yearlyPriceMinor: 4299, taxIncluded: true, vatRate: 0.2, units: "metric", labelRules: "uk" },
  US: { country: "US", locale: "en-US", currency: "USD", yearlyPriceMinor: 5499, taxIncluded: false, vatRate: null, units: "imperial", labelRules: "fda" },
};

/** País por defeito quando não sabemos de onde a pessoa é. */
export const defaultCountry: Country = "PT";

export function isCountry(value: unknown): value is Country {
  return typeof value === "string" && (countries as readonly string[]).includes(value);
}

/**
 * Converte o código de país que a Cloudflare dá (cabeçalho CF-IPCountry, ex.: "PT", "UK")
 * num dos nossos mercados. Fora dos 5 mercados devolve null.
 */
export function countryFromCode(code: string | null | undefined): Country | null {
  if (!code) return null;
  const c = code.trim().toUpperCase();
  if (c === "UK") return "GB";
  return isCountry(c) ? c : null;
}

/** País mais provável para um idioma (ex.: "pt-BR" -> BR). */
export function countryForLocale(locale: string): Country {
  const found = countries.find((c) => markets[c].locale === locale);
  return found ?? defaultCountry;
}

// ---------- Medidas (o perfil guarda sempre cm e kg) ----------

const CM_PER_INCH = 2.54;
const KG_PER_LB = 0.45359237;

/** 178 cm -> { ft: 5, in: 10 } */
export function cmToFtIn(cm: number): { ft: number; in: number } {
  let totalIn = Math.round(cm / CM_PER_INCH);
  const ft = Math.floor(totalIn / 12);
  totalIn -= ft * 12;
  return { ft, in: totalIn };
}

/** 5 ft 10 in -> 178 cm */
export function ftInToCm(ft: number, inches: number): number {
  return Math.round((ft * 12 + inches) * CM_PER_INCH);
}

/** 70 kg -> 154.3 lb (1 casa decimal) */
export function kgToLb(kg: number): number {
  return Math.round((kg / KG_PER_LB) * 10) / 10;
}

/** 150 lb -> 68.039 kg (3 casas: assim 150 lb volta a mostrar 150 lb, e não 149.9). */
export function lbToKg(lb: number): number {
  return Math.round(lb * KG_PER_LB * 1000) / 1000;
}
