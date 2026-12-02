import { useEffect, useState } from "react";
import { locales, localeNames, matchLocale, t, isLocale, type Locale } from "@nutaveo/i18n";
import { modules } from "./modules";

const STORAGE_KEY = "nutaveo.locale";

function initialLocale(): Locale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && isLocale(saved)) return saved;
  } catch {
    // localStorage indisponível (modo privado): usa o idioma do browser.
  }
  return matchLocale(navigator.languages ?? [navigator.language]);
}

export function App() {
  const [locale, setLocale] = useState<Locale>(initialLocale);

  useEffect(() => {
    document.documentElement.lang = locale;
    try {
      localStorage.setItem(STORAGE_KEY, locale);
    } catch {
      // sem problema: o idioma volta a ser detetado na próxima visita.
    }
  }, [locale]);

  return (
    <div className="shell">
      <header className="top">
        <h1>{t(locale, "app.name")}</h1>
        <label className="lang">
          <span className="sr-only">{t(locale, "app.language")}</span>
          <select value={locale} onChange={(e) => setLocale(e.target.value as Locale)}>
            {locales.map((l) => (
              <option key={l} value={l}>
                {localeNames[l]}
              </option>
            ))}
          </select>
        </label>
      </header>

      <p className="tagline">{t(locale, "app.tagline")}</p>

      <nav className="grid" aria-label="Módulos">
        {modules.map((m) => (
          <button key={m.id} className="card" disabled={!m.ready}>
            <span className="icon" aria-hidden="true">
              {m.icon}
            </span>
            <span className="label">{t(locale, m.label)}</span>
            {!m.ready && <span className="soon">{t(locale, "app.comingSoon")}</span>}
          </button>
        ))}
      </nav>

      <footer className="disclaimer">{t(locale, "disclaimer")}</footer>
    </div>
  );
}
