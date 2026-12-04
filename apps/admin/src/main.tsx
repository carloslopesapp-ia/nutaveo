import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { isLocale, matchLocale, type Locale } from "@nutaveo/i18n";
import { App } from "./App";
import { LocaleContext } from "./i18n";
import { applyTheme, initialDark } from "./components/theme-toggle";
import "./index.css";

applyTheme(initialDark());

function initialLocale(): Locale {
  const saved = localStorage.getItem("nutaveo.admin.locale");
  return saved && isLocale(saved) ? saved : matchLocale(navigator.languages);
}

function Root() {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);
  const setLocale = (l: Locale) => {
    localStorage.setItem("nutaveo.admin.locale", l);
    document.documentElement.lang = l;
    setLocaleState(l);
  };
  return (
    <LocaleContext.Provider value={{ locale, setLocale }}>
      <App />
    </LocaleContext.Provider>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
