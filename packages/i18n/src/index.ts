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
