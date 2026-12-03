import { useCallback, useEffect, useState } from "react";
import { locales, localeNames, matchLocale, refineLocale, t, isLocale, type Locale, type MessageKey } from "@nutaveo/i18n";
import { markets, type BillingState, type RecipeCategory, type Country, type MeResponse, type PurchaseKind } from "@nutaveo/domain";
import { modules } from "./modules";
import { ApiError, api } from "./api";
import { LocaleContext } from "./i18n";
import { Auth, type AuthMode } from "./screens/Auth";
import { Consent } from "./screens/Consent";
import { Profile } from "./screens/Profile";
import { Account } from "./screens/Account";
import { Checkout, CreditsSection, DemoBanner } from "./screens/Billing";
import { Plate } from "./screens/Plate";
import { Supermarket } from "./screens/Supermarket";
import { Recipes } from "./screens/Recipes";
import { Exercise } from "./screens/Exercise";
import { Waste } from "./screens/Waste";
import { Hazards } from "./screens/Hazards";
import { Additives } from "./screens/Additives";
import { Tips } from "./screens/Tips";
import { TipOfTheDay } from "./tips/TipOfTheDay";
import { Dictionary } from "./screens/Dictionary";
import { Diabetes } from "./screens/Diabetes";
import { NavContext } from "./nav";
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

type View = "home" | "account" | "profile" | "checkout" | "module";

/**
 * Ecrãs dos módulos. Ficam numa pilha: ao abrir uma ficha a partir de outro ecrã (ex.: um perigo a partir
 * de um prato), o ecrã de baixo fica escondido mas vivo, por isso a leitura não se perde ao voltar.
 */
type ModuleEntry = { view: "plate" } | { view: "supermarket"; tab?: "shopping" } | { view: "recipes"; category?: RecipeCategory; slug?: string } | { view: "hazards"; slug: string | null } | { view: "additives"; code: string | null } | { view: "dictionary"; food: { source: string; code: string } | null } | { view: "tips"; id: string | null } | { view: "diabetes"; lesson: string | null } | { view: "exercise" } | { view: "waste" };
const moduleStart: Record<string, ModuleEntry | undefined> = {
  plate: { view: "plate" },
  supermarket: { view: "supermarket" },
  recipes: { view: "recipes" },
  hazards: { view: "hazards", slug: null },
  additives: { view: "additives", code: null },
  tips: { view: "tips", id: null },
  dictionary: { view: "dictionary", food: null },
  diabetes: { view: "diabetes", lesson: null },
  exercise: { view: "exercise" },
  waste: { view: "waste" },
};

/** Ao voltar do cartão/Bizum, o endereço traz ?payment=<id>. */
function readPaymentReturn(): string | null {
  const url = new URL(location.href);
  const id = url.searchParams.get("payment");
  if (id) history.replaceState(null, "", "/");
  return id;
}

/** O email de lembrete abre a app com ?renew=1. */
function readRenewLink(): boolean {
  const url = new URL(location.href);
  if (!url.searchParams.get("renew")) return false;
  history.replaceState(null, "", "/");
  return true;
}

export function App() {
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const [me, setMe] = useState<MeResponse | null | undefined>(undefined);
  const [view, setView] = useState<View>("home");
  const [entry, setEntry] = useState(readUrl);
  /** País sugerido pela API (onde a pessoa está), usado até haver um no perfil. */
  const [suggestedCountry, setSuggestedCountry] = useState<Country | null>(null);
  const [hadSavedLocale] = useState(() => savedLocale() !== null);
  const [billing, setBilling] = useState<BillingState | null>(null);
  const [purchase, setPurchase] = useState<PurchaseKind>("subscription");
  const [returningPayment] = useState(readPaymentReturn);
  const [renewLink] = useState(readRenewLink);
  const [stack, setStack] = useState<ModuleEntry[]>([]);

  const loadBilling = useCallback(async () => {
    try {
      setBilling(await api<BillingState>("GET", "/me/billing"));
    } catch {
      setBilling(null);
    }
  }, []);

  const ready = Boolean(me && me.termsAccepted && me.profileComplete);
  useEffect(() => {
    if (ready) void loadBilling();
  }, [ready, loadBilling]);

  // Voltou de um pagamento por cartão/Bizum: mostra o ecrã de espera.
  useEffect(() => {
    if (ready && (returningPayment || renewLink)) setView("checkout");
  }, [ready, returningPayment, renewLink]);

  const push = (e: ModuleEntry) => setStack((st) => [...st, e]);
  const pop = () => setStack((st) => st.slice(0, -1));
  const nav = { openHazard: (slug: string) => push({ view: "hazards", slug }), openAdditive: (code: string) => push({ view: "additives", code }), openFood: (source: string, code: string) => push({ view: "dictionary", food: { source, code } }), openDiabetes: (lesson?: string) => push({ view: "diabetes", lesson: lesson ?? null }) };

  const openCheckout = (kind: PurchaseKind) => {
    setPurchase(kind);
    setView("checkout");
  };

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
  } else if (view === "checkout" && billing) {
    content = <Checkout state={billing} kind={purchase} resumePaymentId={returningPayment} onPaid={loadBilling} />;
  } else if (view === "module") {
    const top = stack.length - 1;
    const screen = (e: ModuleEntry) => {
      switch (e.view) {
        case "plate":
          return <Plate billing={billing} onRead={loadBilling} onSubscribe={() => openCheckout("subscription")} />;
        case "supermarket":
          return <Supermarket billing={billing} country={me.country} initialTab={e.tab} onRead={loadBilling} onSubscribe={() => openCheckout("subscription")} onClose={top > 0 ? pop : null} />;
        case "recipes":
          return <Recipes country={me.country} initialCategory={e.category} initialSlug={e.slug} onClose={top > 0 ? pop : null} onOpenShopping={() => push({ view: "supermarket", tab: "shopping" })} />;
        case "hazards":
          return <Hazards country={me.country} initialSlug={e.slug} onClose={top > 0 ? pop : null} />;
        case "additives":
          return <Additives initialCode={e.code} onClose={top > 0 ? pop : null} />;
        case "tips":
          return <Tips initialId={e.id} onClose={top > 0 ? pop : null} />;
        case "diabetes":
          return (
            <Diabetes
              country={me.country}
              healthAllowed={me.consents.health_data.current}
              initialLesson={e.lesson}
              onClose={top > 0 ? pop : null}
              onOpenRecipes={() => push({ view: "recipes", category: "diabetic" })}
              onOpenPlate={() => push({ view: "plate" })}
              onOpenDictionary={() => push({ view: "dictionary", food: null })}
            />
          );
        case "exercise":
          return <Exercise onClose={top > 0 ? pop : null} />;
        case "waste":
          return (
            <Waste
              billing={billing}
              onRead={loadBilling}
              onSubscribe={() => openCheckout("subscription")}
              onOpenShopping={() => push({ view: "supermarket", tab: "shopping" })}
              onOpenRecipe={(slug) => push({ view: "recipes", slug })}
              onClose={top > 0 ? pop : null}
            />
          );
        case "dictionary":
          return <Dictionary country={me.country} initialFood={e.food} onClose={top > 0 ? pop : null} />;
      }
    };
    content = (
      <>
        {stack.map((e, i) => (
          <div key={`${i}:${e.view}`} hidden={i !== top}>
            {screen(e)}
          </div>
        ))}
      </>
    );
  } else if (view === "account") {
    content = (
      <Account
        credits={billing && <CreditsSection state={billing} onBuy={() => openCheckout("credits")} />}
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
        {billing && <DemoBanner state={billing} onSubscribe={() => openCheckout("subscription")} />}
        <TipOfTheDay
          onOpen={(id) => {
            setStack([{ view: "tips", id }]);
            setView("module");
          }}
        />
        <nav className="grid" aria-label={t(locale, "nav.home")}>
          {modules.map((m) => (
            <button key={m.id} className="card" disabled={!m.ready} onClick={() => {
                const start = moduleStart[m.id];
                if (!start) return;
                setStack([start]);
                setView("module");
              }}>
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

  return (
    <LocaleContext.Provider value={locale}>
      <NavContext.Provider value={nav}>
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
      </NavContext.Provider>
    </LocaleContext.Provider>
  );
}
