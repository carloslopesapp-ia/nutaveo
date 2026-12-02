/** Consentimentos (RGPD): Termos obrigatórios; saúde e novidades à parte e opcionais. */
import { useState } from "react";
import { api, errorMessage } from "../api";
import { useLocale, useT } from "../i18n";
import type { MessageKey } from "@nutaveo/i18n";

export const legalUrl = (locale: string, page: "terms" | "privacy") => `https://nutaveo.com/${locale}/${page}`;

export function Consent({ onDone }: { onDone: () => void }) {
  const t = useT();
  const locale = useLocale();
  const [terms, setTerms] = useState(false);
  const [health, setHealth] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await api("POST", "/me/consents", { type: "terms", granted: true });
      await api("POST", "/me/consents", { type: "health_data", granted: health });
      await api("POST", "/me/consents", { type: "marketing", granted: marketing });
      onDone();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel">
      <h2>{t("consent.title")}</h2>
      <p>{t("consent.intro")}</p>
      {error && <p className="error" role="alert">{t(error)}</p>}

      <label className="check">
        <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
        <span>
          {t("consent.terms")} <span className="tag">{t("common.required")}</span>
          <br />
          <a href={legalUrl(locale, "terms")} target="_blank" rel="noreferrer">
            {t("consent.termsLink")}
          </a>
          {" · "}
          <a href={legalUrl(locale, "privacy")} target="_blank" rel="noreferrer">
            {t("consent.privacyLink")}
          </a>
        </span>
      </label>

      <label className="check">
        <input type="checkbox" checked={health} onChange={(e) => setHealth(e.target.checked)} />
        <span>
          {t("consent.health")} <span className="tag">{t("common.optional")}</span>
          <br />
          <small>{t("consent.healthNote")}</small>
        </span>
      </label>

      <label className="check">
        <input type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} />
        <span>
          {t("consent.marketing")} <span className="tag">{t("common.optional")}</span>
        </span>
      </label>

      <button className="btn" disabled={!terms || busy} onClick={submit}>
        {t("consent.continue")}
      </button>
    </section>
  );
}
