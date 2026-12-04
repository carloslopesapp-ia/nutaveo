import { createContext, useContext } from "react";
import { t as translate, type Locale, type MessageKey } from "@nutaveo/i18n";

export const LocaleContext = createContext<{ locale: Locale; setLocale: (l: Locale) => void }>({ locale: "pt-PT", setLocale: () => {} });

/** const t = useT(); t("admin.recipes") */
export function useT() {
  const { locale } = useContext(LocaleContext);
  return (key: MessageKey, vars?: Record<string, string | number>) => translate(locale, key, vars);
}

export const useLocale = () => useContext(LocaleContext);
