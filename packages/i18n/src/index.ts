import ptPT from "./locales/pt-PT.json";
import ptBR from "./locales/pt-BR.json";
import esES from "./locales/es-ES.json";
import enGB from "./locales/en-GB.json";
import enUS from "./locales/en-US.json";

/** Idiomas suportados: um por mercado (PT, BR, ES, UK, US). */
export const locales = ["pt-PT", "pt-BR", "es-ES", "en-GB", "en-US"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "pt-PT";

export const localeNames: Record<Locale, string> = {
  "pt-PT": "Português (Portugal)",
  "pt-BR": "Português (Brasil)",
  "es-ES": "Español",
  "en-GB": "English (UK)",
  "en-US": "English (US)",
};

export type MessageKey = keyof typeof ptPT;
type Messages = Record<MessageKey, string>;

const messages: Record<Locale, Messages> = {
  "pt-PT": ptPT,
  "pt-BR": ptBR,
  "es-ES": esES,
  "en-GB": enGB,
  "en-US": enUS,
};

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}

/** Escolhe o idioma a partir do browser (ex.: "es" -> "es-ES", "en-AU" -> "en-GB"). */
export function matchLocale(preferred: readonly string[]): Locale {
  for (const tag of preferred) {
    if (isLocale(tag)) return tag;
    const lang = tag.toLowerCase().split("-")[0];
    if (lang === "pt") return tag.toLowerCase() === "pt-br" ? "pt-BR" : "pt-PT";
    if (lang === "es") return "es-ES";
    if (lang === "en") return tag.toLowerCase() === "en-us" ? "en-US" : "en-GB";
  }
  return defaultLocale;
}

/** Texto no idioma pedido. `vars` troca {nome} pelo valor (ex.: t(l, "email.greeting", { name: "Ana" })). */
export function t(locale: Locale, key: MessageKey, vars?: Record<string, string | number>): string {
  const text = messages[locale][key] ?? messages[defaultLocale][key];
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** Todas as chaves de texto (para confirmar que nenhum idioma fica para trás). */
export function missingKeys(locale: Locale): MessageKey[] {
  return (Object.keys(messages[defaultLocale]) as MessageKey[]).filter((k) => !(k in messages[locale]));
}

/**
 * Preço no formato de cada país, a partir de cêntimos.
 * Ex.: formatPrice("pt-PT", 4990, "EUR") -> "49,90 €"; formatPrice("en-US", 5499, "USD") -> "$54.99".
 */
export function formatPrice(locale: Locale, amountMinor: number, currency: string): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(amountMinor / 100);
}

/** Número no formato de cada país (ex.: 70,5 em PT e 70.5 nos EUA). */
export function formatNumber(locale: Locale, value: number, maxDecimals = 1): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: maxDecimals }).format(value);
}

/**
 * Afina o idioma com o país detetado: quem tem o browser em "pt" e está no Brasil fica com pt-BR;
 * quem tem "en" e está nos EUA fica com en-US. Se a língua não bater certo, fica a do browser.
 */
export function refineLocale(fromBrowser: Locale, countryLocale: Locale | null): Locale {
  if (!countryLocale) return fromBrowser;
  return fromBrowser.slice(0, 2) === countryLocale.slice(0, 2) ? countryLocale : fromBrowser;
}
