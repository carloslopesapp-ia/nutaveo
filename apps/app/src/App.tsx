import { useCallback, useEffect, useState } from "react";
import { locales, localeNames, matchLocale, refineLocale, t, isLocale, type Locale, type MessageKey } from "@nutaveo/i18n";
import { markets, type Country, type MeResponse } from "@nutaveo/domain";
import { modules } from "./modules";
import { ApiError, api } from "./api";
import { LocaleContext } from "./i18n";
import { Auth, type AuthMode } from "./screens/Auth";
import { Consent } from "./screens/Consent";
import { Profile } from "./screens/Profile";
import { Account } from "./screens/Account";
import { House, UserRound } from "lucide-react";

const STORAGE_KEY = "nutaveo.locale";

function savedLocale(): Locale | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && isLocale(saved)) return saved;
  } catch {
    // localStorage indisponível (modo privado): usa o idioma do browser.
  }
  return null;
}

const browserLocale = () => matchLocale(navigator.languages ?? [navigator.language]);
const initialLocale = (): Locale => savedLocale() ?? browserLocale();

/** Lê o que os links dos emails trazem no endereço (confirmação, recuperação). */
function readUrl(): { mode: AuthMode; token?: string; notice?: MessageKey } {
  const url = new URL(location.href);
  const error = url.searchParams.get("error");
  if (url.pathname === "/reset-password") {
    const token = url.searchParams.get("token") ?? undefined;
    if (token && !error) return { mode: "reset", token };
    history.replaceState(null, "", "/");
    return { mode: "forgot", notice: "error.invalidToken" };
  }
  if (error) {
    history.replaceState(null, "", "/");
    return { mode: "signIn", notice: "error.invalidToken" };
  }
  if (url.searchParams.get("verified")) {
    history.replaceState(null, "", "/");
    return { mode: "signIn", notice: "auth.emailVerified" };
  }
  return { mode: "signIn" };
}

type View = "home" | "account" | "profile";

export function App() {
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const [me, setMe] = useState<MeResponse | null | undefined>(undefined);
  const [view, setView] = useState<View>("home");
  const [entry, setEntry] = useState(readUrl);
  /** País sugerido pela API (onde a pessoa está), usado até haver um no perfil. */
  const [suggestedCountry, setSuggestedCountry] = useState<Country | null>(null);
  const [hadSavedLocale] = useState(() => savedLocale() !== null);

  const loadMe = useCallback(async () => {
    try {
      setMe(await api<MeResponse>("GET", "/me"));
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setMe(null);
      else setMe(null);
    }
  }, []);

  useEffect(() => {
    void loadMe();
  }, [loadMe]);

  // Módulo 2: de que país é a pessoa? Afina o idioma (ex.: "pt" no Brasil -> pt-BR).
  useEffect(() => {
    api<{ detected: Country | null; suggested: Country }>("GET", "/market").then(
      (m) => {
        setSuggestedCountry(m.suggested);
        if (!hadSavedLocale && m.detected) setLocale((l) => refineLocale(l, markets[m.detected!].locale));
      },
      () => undefined,
    );
  }, [hadSavedLocale]);

  useEffect(() => {
    document.documentElement.lang = locale;
    try {
      localStorage.setItem(STORAGE_KEY, locale);
    } catch {
      // sem problema: o idioma volta a ser detetado na próxima visita.
    }
  }, [locale]);

  const changeLocale = (l: Locale) => {
    setLocale(l);
    if (me) void api("PUT", "/me/locale", { locale: l }).catch(() => undefined);
  };

  const signOut = async () => {
    await api("POST", "/auth/sign-out", {}).catch(() => undefined);
    setMe(null);
    setView("home");
    setEntry({ mode: "signIn" });
  };

  let content;
  if (me === undefined) {
    content = <p className="muted">{t(locale, "common.loading")}</p>;
  } else if (me === null) {
    content = (
      <Auth
        key={entry.mode + (entry.notice ?? "")}
        initialMode={entry.mode}
        resetToken={entry.token}
        notice={entry.notice}
        onSignedIn={loadMe}
      />
    );
  } else if (!me.termsAccepted) {
    content = <Consent onDone={loadMe} />;
  } else if (!me.profileComplete || view === "profile") {
    content = (
      <Profile
        consents={me.consents}
        suggestedCountry={suggestedCountry}
        onDone={async () => {
          await loadMe();
          setView("home");
        }}
      />
    );
  } else if (view === "account") {
    content = (
      <Account
        me={me}
        onChanged={(consents) => setMe({ ...me, consents })}
        onEditProfile={() => setView("profile")}
        onSignOut={signOut}
        onDeleted={() => {
          setMe(null);
          setView("home");
          setEntry({ mode: "signIn", notice: "account.deleted" });
        }}
      />
    );
  } else {
    content = (
      <>
        <p className="tagline">{t(locale, "app.tagline")}</p>
        <nav className="grid" aria-label={t(locale, "nav.home")}>
          {modules.map((m) => (
            <button key={m.id} className="card" disabled={!m.ready}>
              <span className="icon" aria-hidden="true">
                <m.icon size={24} strokeWidth={2} />
              </span>
              <span className="label">{t(locale, m.label)}</span>
              {!m.ready && <span className="soon">{t(locale, "app.comingSoon")}</span>}
            </button>
          ))}
        </nav>
      </>
    );
  }

  const ready = me && me.termsAccepted && me.profileComplete;

  return (
    <LocaleContext.Provider value={locale}>
      <div className="shell">
        <header className="top">
          <h1 className="brand">
            <img src="/logo-word.png" alt={t(locale, "app.name")} height={28} />
          </h1>
          <label className="lang">
            <span className="sr-only">{t(locale, "app.language")}</span>
            <select value={locale} onChange={(e) => changeLocale(e.target.value as Locale)}>
              {locales.map((l) => (
                <option key={l} value={l}>
                  {localeNames[l]}
                </option>
              ))}
            </select>
          </label>
        </header>

        {ready && (
          <nav className="tabs">
            <button className={view === "home" ? "tab on" : "tab"} onClick={() => setView("home")}>
              <House size={18} aria-hidden="true" /> {t(locale, "nav.home")}
            </button>
            <button className={view === "account" ? "tab on" : "tab"} onClick={() => setView("account")}>
              <UserRound size={18} aria-hidden="true" /> {t(locale, "nav.account")}
            </button>
          </nav>
        )}

        <main>{content}</main>

        <footer className="disclaimer">{t(locale, "disclaimer")}</footer>
      </div>
    </LocaleContext.Provider>
  );
}
