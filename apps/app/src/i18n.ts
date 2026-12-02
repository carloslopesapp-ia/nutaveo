import { createContext, useContext } from "react";
import { t as translate, type Locale, type MessageKey } from "@nutaveo/i18n";

export const LocaleContext = createContext<Locale>("pt-PT");

/** Hook: const t = useT(); t("auth.signIn") */
export function useT() {
  const locale = useContext(LocaleContext);
  return (key: MessageKey, vars?: Record<string, string | number>) => translate(locale, key, vars);
}

export function useLocale() {
  return useContext(LocaleContext);
}
