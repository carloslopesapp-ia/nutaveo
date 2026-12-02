/**
 * Módulo 1: demo, assinatura e créditos.
 *
 * Analogia: é a bilheteira. Cada conta recebe um bilhete de prova (DEMO_LIMITS).
 * Quando acaba, as leituras fecham até haver assinatura. Quem assina recebe
 * também uma carteira de créditos para o agente de consulta.
 *
 * Mudar um número de negócio é mudar aqui (e publicar).
 */
import { markets, type Country, type Currency } from "./markets";

/** Leituras grátis por conta, uma única vez (não renovam). */
export const DEMO_LIMITS = { plate: 8, product: 16 } as const;
export type ReadingKind = keyof typeof DEMO_LIMITS;
export const readingKinds = Object.keys(DEMO_LIMITS) as ReadingKind[];

/** Duração de uma assinatura paga. */
export const SUBSCRIPTION_DAYS = 365;

/**
 * Direito de arrependimento (UE: 14 dias). Se a pessoa não pedir para começar já,
 * o acesso só abre depois deste prazo.
 */
export const WITHDRAWAL_DAYS = 14;

/**
 * Créditos do agente de consulta. NÚMEROS PROVISÓRIOS: o Carlos decide os finais.
 * `includedCredits`: os que vêm com cada ano de assinatura.
 * `creditPack`: pacote extra (quantidade e preço por país, em cêntimos).
 */
export const CREDITS = {
  includedCredits: 100,
  packSize: 50,
  packPriceMinor: { PT: 499, ES: 499, BR: 1490, GB: 449, US: 549 } satisfies Record<Country, number>,
} as const;

export const paymentMethods = ["mbway", "multibanco", "card", "bizum", "pix"] as const;
export type PaymentMethod = (typeof paymentMethods)[number];

/**
 * Métodos de pagamento abertos em cada país (decisão do Carlos, 2026-12-02: os 5 países já,
 * cartão em todos, mais o método rápido de cada país que a Eupago oferece).
 * Lista vazia = pagamentos "em breve" nesse país.
 */
export const paymentMethodsByCountry: Record<Country, PaymentMethod[]> = {
  PT: ["mbway", "multibanco", "card"],
  ES: ["bizum", "card"],
  BR: ["pix", "card"],
  GB: ["card"],
  US: ["card"],
};

export type PurchaseKind = "subscription" | "credits";

/** Preço de uma compra num país, em cêntimos da moeda do país. */
export function priceFor(kind: PurchaseKind, country: Country): { amountMinor: number; currency: Currency } {
  const m = markets[country];
  return { amountMinor: kind === "subscription" ? m.yearlyPriceMinor : CREDITS.packPriceMinor[country], currency: m.currency };
}

export type PaymentStatus = "pending" | "paid" | "failed" | "expired" | "refunded";

/** O que a app precisa de saber para mostrar contadores, bloqueio e loja. */
export type BillingState = {
  country: Country;
  subscription: { active: boolean; startsAt: string | null; endsAt: string | null };
  demo: Record<ReadingKind, { used: number; limit: number }>;
  /** Pode fazer leituras deste tipo agora? */
  canRead: Record<ReadingKind, boolean>;
  credits: number;
  offer: {
    methods: PaymentMethod[];
    subscription: { amountMinor: number; currency: Currency; taxIncluded: boolean };
    creditPack: { credits: number; amountMinor: number; currency: Currency };
  };
};

/** Dados de pagamento que a app mostra enquanto espera (ex.: referência Multibanco). */
export type PaymentView = {
  id: string;
  kind: PurchaseKind;
  method: PaymentMethod;
  status: PaymentStatus;
  amountMinor: number;
  currency: Currency;
  /** Cartão e Bizum: endereço para onde a app leva a pessoa. */
  redirectUrl?: string;
  /** Multibanco: entidade e referência para pagar no multibanco ou homebanking. */
  multibanco?: { entity: string; reference: string };
  /** Pix: código "copia e cola" (e imagem do QR, se a Eupago a devolver). */
  pix?: { code: string; qrImage?: string };
  createdAt: string;
};
