/**
 * A "tomada" de pagamentos. A Eupago é a primeira ficha; outro fornecedor
 * (ex.: para Reino Unido ou EUA) liga-se aqui sem mexer no resto da API.
 */
import type { Currency, PaymentMethod, PaymentStatus } from "@nutaveo/domain";

export type CreatePaymentInput = {
  /** O nosso id do pagamento (vai como identificador para a Eupago). */
  paymentId: string;
  method: PaymentMethod;
  amountMinor: number;
  currency: Currency;
  /** MB WAY e Bizum: telemóvel da pessoa. */
  phone?: string;
  /** Cartão e Bizum: para onde a pessoa volta depois de pagar. */
  returnUrl: string;
  /** Endereço do aviso (webhook) para este fornecedor. */
  webhookUrl: string;
  locale: string;
  /** Para a fatura que a Eupago emite e envia. Nunca dados de saúde. */
  customer: { name: string; email: string; taxId: string | null };
};

export type CreatePaymentResult = {
  providerRef: string | null;
  redirectUrl?: string;
  multibanco?: { entity: string; reference: string };
  pix?: { code: string; qrImage?: string };
};

/** O que um aviso (webhook) diz, já verificado. */
export type PaymentNotice = {
  /** Id único do evento, para ignorar repetições. */
  eventId: string;
  /** O nosso id do pagamento. */
  paymentId: string;
  status: PaymentStatus;
  amountMinor: number;
};

export interface PaymentProvider {
  readonly name: string;
  create(input: CreatePaymentInput): Promise<CreatePaymentResult>;
  /**
   * Verifica a assinatura do aviso e traduz o conteúdo.
   * Devolve null se o aviso não for autêntico (quem chama responde 401).
   */
  parseWebhook(rawBody: string, headers: Headers): Promise<PaymentNotice[] | null>;
}
