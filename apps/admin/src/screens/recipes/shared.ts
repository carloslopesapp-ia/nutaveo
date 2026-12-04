import { useEffect, useState } from "react";
import { countries, type AdminCategory } from "@nutaveo/domain";
import type { MessageKey } from "@nutaveo/i18n";
import { ApiError, api } from "@/api";
import { useLocale, useT } from "@/i18n";

export const countryKey = (c: string) => `country.${c}` as MessageKey;
export { countries };

/** Categorias (nome no idioma do painel). */
export function useCategories() {
  const { locale } = useLocale();
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    api<{ categories: AdminCategory[] }>("GET", "/admin/recipe-categories").then((r) => setCategories(r.categories), () => {});
  }, [tick]);
  const name = (c: AdminCategory) => c.names[locale] ?? c.slug;
  return { categories, name, reload: () => setTick((n) => n + 1) };
}

/** Texto de um erro da API (cada código tem a sua frase; o resto cai na frase geral). */
export function useErrorText() {
  const t = useT();
  return (e: unknown): string => {
    const code = e instanceof ApiError ? e.code : "";
    const key = `admin.rb.err.${code}` as MessageKey;
    try {
      const text = t(key);
      const base = text && text !== key ? text : t("error.generic");
      return e instanceof ApiError && e.detail ? `${base} (${e.detail})` : base;
    } catch {
      return t("error.generic");
    }
  };
}

export const minutesLabel = (n: number) => `${n} min`;
export const money = (minor: number, currency: string, locale: string) =>
  new Intl.NumberFormat(locale, { style: "currency", currency }).format(minor / 100);
