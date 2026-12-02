/** A minha conta: perfil, autorizações, exportar e apagar (direitos do RGPD). */
import { useState, type ReactNode } from "react";
import { formatPrice, type MessageKey } from "@nutaveo/i18n";
import { markets, type ConsentState, type ConsentType, type MeResponse } from "@nutaveo/domain";
import { API_URL, api, errorMessage } from "../api";
import { useLocale, useT } from "../i18n";

type Props = {
  me: MeResponse;
  onChanged: (consents: ConsentState) => void;
  onEditProfile: () => void;
  onSignOut: () => void;
  onDeleted: () => void;
  /** Secção de créditos (Módulo 1). */
  credits?: ReactNode;
};

export function Account({ me, onChanged, onEditProfile, onSignOut, onDeleted, credits }: Props) {
  const t = useT();
  const locale = useLocale();
  const market = me.country ? markets[me.country] : null;
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const [deleteCheck, setDeleteCheck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const setConsent = (type: ConsentType, granted: boolean) =>
    run(async () => {
      onChanged(await api<ConsentState>("POST", "/me/consents", { type, granted }));
      setConfirmWithdraw(false);
    });

  const exportData = () =>
    run(async () => {
      const res = await fetch(`${API_URL}/me/export`, { credentials: "include" });
      if (!res.ok) throw new Error("export");
      const blob = await res.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `nutaveo-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
    });

  const deleteAccount = () =>
    run(async () => {
      await api("DELETE", "/me", { confirm: "DELETE" });
      onDeleted();
    });

  const health = me.consents.health_data.current;
  const marketing = me.consents.marketing.current;

  return (
    <section className="panel">
      <h2>{t("account.title")}</h2>
      <p className="muted">
        {me.user.name} · {me.user.email}
      </p>
      {error && <p className="error" role="alert">{t(error)}</p>}

      <button className="btn secondary" onClick={onEditProfile}>
        {t("account.editProfile")}
      </button>

      {market && (
        <>
          <h3>{t("market.title")}</h3>
          <div className="setting">
            <div>
              <strong>{t("market.country")}</strong>
              <div className="muted small">{t(`country.${market.country}`)}</div>
            </div>
          </div>
          <div className="setting">
            <div>
              <strong>{t("market.price", { price: formatPrice(locale, market.yearlyPriceMinor, market.currency) })}</strong>
              <div className="muted small">{market.taxIncluded ? t("market.taxIncluded") : t("market.taxExtra")}</div>
            </div>
          </div>
          <div className="setting">
            <div>
              <strong>{t("market.units")}</strong>
              <div className="muted small">{t(`units.${market.units}`)}</div>
            </div>
          </div>
          <p className="muted small">{t("market.changeHint")}</p>
        </>
      )}

      {credits}

      <h3>{t("account.consents")}</h3>
      <div className="setting">
        <div>
          <strong>{t("account.healthConsent")}</strong>
          <div className="muted small">{health ? t("account.on") : t("account.off")}</div>
        </div>
        {health ? (
          <button className="btn secondary" disabled={busy} onClick={() => setConfirmWithdraw(true)}>
            {t("account.withdraw")}
          </button>
        ) : (
          <button className="btn secondary" disabled={busy} onClick={() => setConsent("health_data", true)}>
            {t("account.grant")}
          </button>
        )}
      </div>
      {confirmWithdraw && (
        <div className="warn">
          <p>{t("account.withdrawHealthConfirm")}</p>
          <div className="row">
            <button className="btn secondary" onClick={() => setConfirmWithdraw(false)}>
              {t("account.cancel")}
            </button>
            <button className="btn danger" disabled={busy} onClick={() => setConsent("health_data", false)}>
              {t("account.confirm")}
            </button>
          </div>
        </div>
      )}
      <div className="setting">
        <div>
          <strong>{t("account.marketingConsent")}</strong>
          <div className="muted small">{marketing ? t("account.on") : t("account.off")}</div>
        </div>
        <button className="btn secondary" disabled={busy} onClick={() => setConsent("marketing", !marketing)}>
          {marketing ? t("account.withdraw") : t("account.grant")}
        </button>
      </div>

      <h3>{t("account.yourData")}</h3>
      <p className="muted small">{t("account.exportHelp")}</p>
      <button className="btn secondary" disabled={busy} onClick={exportData}>
        {t("account.export")}
      </button>

      <div className="warn">
        <strong>{t("account.delete")}</strong>
        <p className="small">{t("account.deleteHelp")}</p>
        <label className="check">
          <input type="checkbox" checked={deleteCheck} onChange={(e) => setDeleteCheck(e.target.checked)} />
          <span>{t("account.deleteCheck")}</span>
        </label>
        <button className="btn danger" disabled={!deleteCheck || busy} onClick={deleteAccount}>
          {t("account.delete")}
        </button>
      </div>

      <button className="btn secondary" onClick={onSignOut}>
        {t("auth.signOut")}
      </button>
    </section>
  );
}
