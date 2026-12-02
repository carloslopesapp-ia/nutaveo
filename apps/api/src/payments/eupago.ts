/**
 * Ficha Eupago da tomada de pagamentos.
 * Documentação: https://docs.eupago.pt/reference/api-eupago
 *
 * A VALIDAR NO SANDBOX (a documentação pública não mostra todos os campos):
 * - nomes exatos dentro de "payment" e "customer" (MB WAY, cartão, Bizum, Pix);
 * - se cartão e Pix cobram em GBP, USD e BRL (ou só em euros);
 * - campos da resposta Pix (código "copia e cola");
 * - campos da resposta Multibanco (entidade/referencia);
 * - se a assinatura X-Signature do aviso é feita sobre o corpo inteiro ou sobre o campo "data".
 * Os testes automáticos cobrem a nossa lógica; estes detalhes confirmam-se com as chaves de sandbox.
 */
import type { PaymentStatus } from "@nutaveo/domain";
import { hmacBase64, timingSafeEqual } from "./hmac";
import type { CreatePaymentInput, CreatePaymentResult, PaymentNotice, PaymentProvider } from "./types";

export type EupagoConfig = {
  apiKey: string;
  webhookSecret: string;
  sandbox: boolean;
  fetch?: typeof fetch;
};

const STATUS: Record<string, PaymentStatus | undefined> = {
  paid: "paid",
  refund: "refunded",
  refunded: "refunded",
  error: "failed",
  cancel: "failed",
  canceled: "failed",
  expired: "expired",
};

type EupagoWebhook = {
  transactions?: { identifier?: string; trid?: string | number; status?: string; amount?: number | string; method?: string };
  data?: string;
};

export function eupagoProvider(cfg: EupagoConfig): PaymentProvider {
  const base = cfg.sandbox ? "https://sandbox.eupago.pt" : "https://clientes.eupago.pt";
  const doFetch = cfg.fetch ?? fetch;

  async function post(path: string, body: unknown, useHeaderKey = true) {
    const res = await doFetch(base + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(useHeaderKey ? { Authorization: `ApiKey ${cfg.apiKey}` } : {}),
      },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok || !data) throw new Error(`eupago ${path} ${res.status}`);
    return data;
  }

  return {
    name: "eupago",

    async create(input: CreatePaymentInput): Promise<CreatePaymentResult> {
      const value = input.amountMinor / 100;
      const lang = input.locale.slice(0, 2).toUpperCase();

      if (input.method === "multibanco") {
        const d = await post(
          "/clientes/rest_api/multibanco/create",
          { chave: cfg.apiKey, valor: value, id: input.paymentId, per_dup: 0, email: input.customer.email },
          false,
        );
        if (d.sucesso === false) throw new Error(`eupago multibanco ${String(d.resposta ?? "")}`);
        return {
          providerRef: String(d.referencia ?? ""),
          multibanco: { entity: String(d.entidade ?? ""), reference: formatReference(String(d.referencia ?? "")) },
        };
      }

      const payment = {
        identifier: input.paymentId,
        amount: { value, currency: input.currency },
        successUrl: input.returnUrl,
        failUrl: input.returnUrl,
        backUrl: input.returnUrl,
        lang,
        ...(input.phone ? { customerPhone: input.phone.replace(/^\+351/, ""), countryCode: "+351" } : {}),
      };
      // A Eupago emite a fatura e envia-a ao cliente (notify). Nomes dos campos a confirmar no sandbox.
      const customer = {
        notify: true,
        name: input.customer.name,
        email: input.customer.email,
        ...(input.customer.taxId ? { vat: input.customer.taxId } : {}),
      };
      const path = {
        mbway: "/api/v1.02/mbway/create",
        card: "/api/v1.02/creditcard/create",
        bizum: "/api/v1.02/bizum/create",
        pix: "/api/v1.02/pix/create",
      }[input.method];
      const d = await post(path, { payment, customer });
      if (d.transactionStatus && String(d.transactionStatus).toLowerCase() !== "success") {
        throw new Error(`eupago ${input.method} ${String(d.text ?? d.transactionStatus)}`);
      }
      return {
        providerRef: d.transactionID ? String(d.transactionID) : null,
        redirectUrl: typeof d.redirectUrl === "string" ? d.redirectUrl : undefined,
        // Pix: nomes dos campos a confirmar no sandbox.
        ...(input.method === "pix" && typeof (d.pixCode ?? d.qrCodeText ?? d.emv) === "string"
          ? { pix: { code: String(d.pixCode ?? d.qrCodeText ?? d.emv), qrImage: typeof d.qrCode === "string" ? d.qrCode : undefined } }
          : {}),
      };
    },

    async parseWebhook(rawBody: string, headers: Headers): Promise<PaymentNotice[] | null> {
      const sig = headers.get("X-Signature") ?? "";
      let body: EupagoWebhook;
      try {
        body = JSON.parse(rawBody) as EupagoWebhook;
      } catch {
        return null;
      }
      const candidates = [rawBody, ...(typeof body.data === "string" ? [body.data] : [])];
      let ok = false;
      for (const c of candidates) if (timingSafeEqual(sig, await hmacBase64(cfg.webhookSecret, c))) ok = true;
      if (!ok) return null;
      // Avisos cifrados (encrypt=true) não estão ligados: no backoffice deixar a cifra desligada.
      const t = body.transactions;
      if (!t?.identifier || t.trid === undefined || !t.status) return [];
      const status = STATUS[t.status.toLowerCase()];
      if (!status) return [];
      return [
        {
          eventId: `${t.trid}:${status}`,
          paymentId: t.identifier,
          status,
          amountMinor: Math.round(Number(t.amount) * 100),
        },
      ];
    },
  };
}

/** "123456789" -> "123 456 789", como aparece nos multibancos. */
function formatReference(r: string): string {
  return r.replace(/\D/g, "").replace(/(\d{3})(?=\d)/g, "$1 ");
}
