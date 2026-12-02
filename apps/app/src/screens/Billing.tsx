/**
 * Módulo 1: contador da demo, ecrã de assinar/comprar créditos e espera do pagamento.
 * A app nunca decide se está pago: pergunta à API até a Eupago confirmar.
 */
import { useEffect, useState } from "react";
import { formatPrice, type MessageKey } from "@nutaveo/i18n";
import { CREDITS, type BillingState, type PaymentMethod, type PaymentView, type PurchaseKind } from "@nutaveo/domain";
import { Check, Copy, CreditCard, Landmark, QrCode, Smartphone } from "lucide-react";
import { ApiError, api, errorMessage } from "../api";
import { useLocale, useT } from "../i18n";

const methodIcon = { mbway: Smartphone, multibanco: Landmark, card: CreditCard, bizum: Smartphone, pix: QrCode } as const;

function useDate() {
  const locale = useLocale();
  return (iso: string) => new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(new Date(iso));
}

/** Faixa no topo da Início: leituras grátis que restam, ou assinatura ativa. */
export function DemoBanner({ state, onSubscribe }: { state: BillingState; onSubscribe: () => void }) {
  const t = useT();
  const date = useDate();
  const sub = state.subscription;
  if (sub.active) {
    // Nos últimos 30 dias aparece o botão de renovar (pagamento único, sem cobrança automática).
    const soon = Date.parse(sub.endsAt!) - Date.now() < 30 * 86_400_000;
    return (
      <div className="info small-banner">
        {t("billing.activeUntil", { date: date(sub.endsAt!) })}
        {soon && state.offer.methods.length > 0 && (
          <button className="btn secondary renew" onClick={onSubscribe}>
            {t("billing.renew")}
          </button>
        )}
      </div>
    );
  }
  if (sub.startsAt && Date.parse(sub.startsAt) > Date.now()) {
    return <p className="info small-banner">{t("billing.startsOn", { date: date(sub.startsAt) })}</p>;
  }
  const left = (k: "plate" | "product") => Math.max(0, state.demo[k].limit - state.demo[k].used);
  const over = !state.canRead.plate && !state.canRead.product;
  return (
    <div className="demo">
      <strong>{t("billing.demoTitle")}</strong>
      <div className="small">{t("billing.demoPlates", { left: left("plate"), limit: state.demo.plate.limit })}</div>
      <div className="small">{t("billing.demoProducts", { left: left("product"), limit: state.demo.product.limit })}</div>
      {over && <p className="muted">{t("billing.demoOver")}</p>}
      <button className="btn secondary" onClick={onSubscribe}>
        {t("billing.subscribe")}
      </button>
    </div>
  );
}

type Props = {
  state: BillingState;
  kind: PurchaseKind;
  /** Pagamento a acompanhar (ex.: ao voltar do cartão). */
  resumePaymentId?: string | null;
  onPaid: () => void;
};

export function Checkout({ state, kind, resumePaymentId, onPaid }: Props) {
  const t = useT();
  const locale = useLocale();
  const methods = state.offer.methods;
  const [method, setMethod] = useState<PaymentMethod | null>(methods[0] ?? null);
  const [phone, setPhone] = useState("");
  const [taxId, setTaxId] = useState("");
  const [waiver, setWaiver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [payment, setPayment] = useState<PaymentView | null>(null);
  const [watchId, setWatchId] = useState<string | null>(resumePaymentId ?? null);

  const price = kind === "subscription" ? state.offer.subscription : state.offer.creditPack;
  const priceText = formatPrice(locale, price.amountMinor, price.currency);

  // Pergunta à API de 3 em 3 segundos até o pagamento deixar de estar pendente.
  useEffect(() => {
    if (!watchId) return;
    let stop = false;
    const tick = async () => {
      try {
        const p = await api<PaymentView>("GET", `/me/billing/payments/${watchId}`);
        if (stop) return;
        setPayment(p);
        if (p.status === "paid") onPaid();
        if (p.status !== "pending") return;
      } catch {
        // falha de rede: tenta outra vez
      }
      if (!stop) timer = setTimeout(tick, 3000);
    };
    let timer = setTimeout(tick, 0);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [watchId, onPaid]);

  async function pay() {
    if (!method) return;
    setBusy(true);
    setError(null);
    try {
      const p = await api<PaymentView>("POST", "/me/billing/checkout", {
        kind,
        method,
        waiver: kind === "credits" ? true : waiver,
        ...(method === "mbway" ? { phone } : {}),
        ...(taxId.trim() ? { taxId: taxId.trim() } : {}),
      });
      setPayment(p);
      if (p.redirectUrl) {
        location.href = p.redirectUrl;
        return;
      }
      setWatchId(p.id);
    } catch (e) {
      setError(e instanceof ApiError && e.status === 400 && method === "mbway" ? "error.phone" : e instanceof ApiError && e.status >= 500 ? "error.payment" : errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (payment && payment.status !== "failed" && payment.status !== "expired") {
    return (
      <section className="panel">
        <h2>{kind === "subscription" ? t("billing.planTitle") : t("billing.packTitle")}</h2>
        {payment.status === "paid" ? (
          <p className="info">{t("billing.paid")}</p>
        ) : (
          <>
            {payment.method === "mbway" && <p className="info">{t("billing.waitMbway")}</p>}
            {payment.pix && <PixCode code={payment.pix.code} qrImage={payment.pix.qrImage} />}
            {payment.multibanco && (
              <>
                <p className="muted">{t("billing.waitMultibanco")}</p>
                <div className="mb">
                  <div><span className="small">{t("billing.entity")}</span><strong>{payment.multibanco.entity}</strong></div>
                  <div><span className="small">{t("billing.reference")}</span><strong>{payment.multibanco.reference}</strong></div>
                  <div><span className="small">{t("billing.amount")}</span><strong>{formatPrice(locale, payment.amountMinor, payment.currency)}</strong></div>
                </div>
              </>
            )}
            <p className="muted small">{t("billing.waiting")}</p>
          </>
        )}
      </section>
    );
  }

  return (
    <section className="panel">
      <h2>{kind === "subscription" ? t("billing.planTitle") : t("billing.packTitle")}</h2>
      {payment && <p className="error" role="alert">{t("billing.failed")}</p>}
      {error && <p className="error" role="alert">{t(error)}</p>}

      {kind === "subscription" ? (
        <>
          <p className="price">{t("billing.perYear", { price: priceText })}</p>
          <ul className="benefits">
            {(
              [
                ["billing.benefitReadings", {}],
                ["billing.benefitModules", {}],
                ["billing.benefitCredits", { credits: CREDITS.includedCredits }],
              ] as const
            ).map(([k, v]) => (
              <li key={k}>
                <Check size={18} aria-hidden="true" /> {t(k, v)}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="price">{t("billing.buyPack", { credits: state.offer.creditPack.credits, price: priceText })}</p>
      )}

      {methods.length === 0 ? (
        <p className="info">{t("billing.unavailable")}</p>
      ) : (
        <div className="form">
          <fieldset>
            <legend>{t("billing.method")}</legend>
            {methods.map((m) => {
              const Icon = methodIcon[m];
              return (
                <label key={m} className="radio">
                  <input type="radio" name="method" checked={method === m} onChange={() => setMethod(m)} />
                  <Icon size={18} aria-hidden="true" /> {t(`billing.method.${m}`)}
                </label>
              );
            })}
          </fieldset>
          {method === "mbway" && (
            <label>
              {t("billing.phone")}
              <input type="tel" inputMode="tel" autoComplete="tel" placeholder="912 345 678" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </label>
          )}
          <label>
            {t("billing.taxId")} <span className="small">({t("common.optional")})</span>
            <input value={taxId} onChange={(e) => setTaxId(e.target.value)} />
          </label>
          {kind === "subscription" && (
            <>
              <label className="check">
                <input type="checkbox" checked={waiver} onChange={(e) => setWaiver(e.target.checked)} />
                <span>{t("billing.waiver")}</span>
              </label>
              {!waiver && <p className="muted small">{t("billing.waiverHelp")}</p>}
            </>
          )}
          <button className="btn" disabled={busy || !method || (method === "mbway" && phone.trim().length < 9)} onClick={pay}>
            {t("billing.pay", { price: priceText })}
          </button>
        </div>
      )}
    </section>
  );
}

/** Secção "Os meus créditos" na conta. */
export function CreditsSection({ state, onBuy }: { state: BillingState; onBuy: () => void }) {
  const t = useT();
  const locale = useLocale();
  const pack = state.offer.creditPack;
  return (
    <>
      <h3>{t("billing.credits")}</h3>
      <div className="setting">
        <div>
          <strong>{t("billing.creditsBalance", { credits: state.credits })}</strong>
          <div className="muted small">{t("billing.creditsHelp")}</div>
        </div>
      </div>
      {state.subscription.active && state.offer.methods.length > 0 && (
        <button className="btn secondary" onClick={onBuy}>
          {t("billing.buyPack", { credits: pack.credits, price: formatPrice(locale, pack.amountMinor, pack.currency) })}
        </button>
      )}
    </>
  );
}

function PixCode({ code, qrImage }: { code: string; qrImage?: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  return (
    <>
      <p className="muted">{t("billing.waitPix")}</p>
      {qrImage && <img className="qr" src={qrImage.startsWith("data:") || qrImage.startsWith("http") ? qrImage : `data:image/png;base64,${qrImage}`} alt="" />}
      <code className="pix">{code}</code>
      <button
        className="btn secondary"
        onClick={() => navigator.clipboard.writeText(code).then(() => setCopied(true), () => undefined)}
      >
        <Copy size={16} aria-hidden="true" /> {copied ? t("billing.copied") : t("billing.copy")}
      </button>
    </>
  );
}
