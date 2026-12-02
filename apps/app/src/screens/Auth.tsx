/** Entrar, criar conta, confirmar email, esqueci-me e nova palavra-passe. */
import { useState, type FormEvent } from "react";
import type { MessageKey } from "@nutaveo/i18n";
import { api, appUrl, errorMessage } from "../api";
import { useLocale, useT } from "../i18n";

export type AuthMode = "signIn" | "signUp" | "forgot" | "checkEmail" | "reset";

type Props = {
  initialMode?: AuthMode;
  resetToken?: string;
  notice?: MessageKey;
  onSignedIn: () => void;
};

export function Auth({ initialMode = "signIn", resetToken, notice, onSignedIn }: Props) {
  const t = useT();
  const locale = useLocale();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [info, setInfo] = useState<MessageKey | null>(notice ?? null);

  const go = (m: AuthMode) => {
    setMode(m);
    setError(null);
    setInfo(null);
  };

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      const key = errorMessage(e);
      setError(key);
    } finally {
      setBusy(false);
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const callbackURL = appUrl("/?verified=1");
    if (mode === "signUp")
      return run(async () => {
        await api("POST", "/auth/sign-up/email", { name, email, password, locale, callbackURL });
        go("checkEmail");
      });
    if (mode === "signIn")
      return run(async () => {
        await api("POST", "/auth/sign-in/email", { email, password, callbackURL });
        onSignedIn();
      });
    if (mode === "forgot")
      return run(async () => {
        await api("POST", "/auth/request-password-reset", { email, redirectTo: appUrl("/reset-password") });
        setInfo("auth.resetSent");
      });
    if (mode === "reset")
      return run(async () => {
        await api("POST", "/auth/reset-password", { token: resetToken, newPassword: password });
        history.replaceState(null, "", "/");
        setPassword("");
        go("signIn");
        setInfo("auth.passwordChanged");
      });
  };

  const resend = () =>
    run(async () => {
      await api("POST", "/auth/send-verification-email", { email, callbackURL: appUrl("/?verified=1") });
      setInfo("auth.resent");
    });

  const titles: Record<AuthMode, MessageKey> = {
    signIn: "auth.signIn",
    signUp: "auth.signUp",
    forgot: "auth.resetTitle",
    checkEmail: "auth.checkEmailTitle",
    reset: "auth.newPassword",
  };

  return (
    <section className="panel">
      {(mode === "signIn" || mode === "signUp") && <img className="hero-mark" src="/logo-mark.png" alt="" />}
      <h2>{t(titles[mode])}</h2>
      {info && <p className="info" role="status">{t(info)}</p>}
      {error && <p className="error" role="alert">{t(error)}</p>}

      {mode === "checkEmail" ? (
        <>
          <p>{t("auth.checkEmailBody", { email })}</p>
          <button className="btn secondary" onClick={resend} disabled={busy}>
            {t("auth.resend")}
          </button>
          <button className="link" onClick={() => go("signIn")}>
            {t("auth.signIn")}
          </button>
        </>
      ) : (
        <form onSubmit={submit} className="form">
          {mode === "forgot" && <p>{t("auth.resetBody")}</p>}
          {mode === "signUp" && (
            <label>
              {t("auth.name")}
              <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} autoComplete="given-name" />
            </label>
          )}
          {mode !== "reset" && (
            <label>
              {t("auth.email")}
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
            </label>
          )}
          {(mode === "signIn" || mode === "signUp" || mode === "reset") && (
            <label>
              {mode === "reset" ? t("auth.newPassword") : t("auth.password")}
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={mode === "signIn" ? 1 : 10}
                maxLength={128}
                autoComplete={mode === "signIn" ? "current-password" : "new-password"}
              />
              {mode !== "signIn" && <small>{t("auth.passwordHint")}</small>}
            </label>
          )}
          <button className="btn" type="submit" disabled={busy}>
            {mode === "signIn" && t("auth.signIn")}
            {mode === "signUp" && t("auth.signUp")}
            {mode === "forgot" && t("auth.resetSend")}
            {mode === "reset" && t("auth.savePassword")}
          </button>
        </form>
      )}

      <div className="alt">
        {mode === "signIn" && (
          <>
            <button className="link" onClick={() => go("forgot")}>
              {t("auth.forgot")}
            </button>
            <p>
              {t("auth.noAccount")}{" "}
              <button className="link" onClick={() => go("signUp")}>
                {t("auth.signUp")}
              </button>
            </p>
          </>
        )}
        {mode === "signUp" && (
          <p>
            {t("auth.haveAccount")}{" "}
            <button className="link" onClick={() => go("signIn")}>
              {t("auth.signIn")}
            </button>
          </p>
        )}
        {mode === "forgot" && (
          <button className="link" onClick={() => go("signIn")}>
            {t("common.back")}
          </button>
        )}
      </div>
    </section>
  );
}
