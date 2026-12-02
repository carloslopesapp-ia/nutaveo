/**
 * Regras do Módulo 1: demo, assinatura e créditos. A fatura é emitida e enviada pela Eupago.
 *
 * Regra de ouro: só um aviso verificado do fornecedor marca um pagamento como pago.
 * Tudo aqui é seguro contra repetições (o mesmo aviso duas vezes não dá 2 anos).
 */
import { and, eq, gt, inArray, lte, or, sql } from "drizzle-orm";
import {
  CREDITS,
  DEMO_LIMITS,
  SUBSCRIPTION_DAYS,
  WITHDRAWAL_DAYS,
  defaultCountry,
  isCountry,
  markets,
  paymentMethodsByCountry,
  priceFor,
  type BillingState,
  type Country,
  type PaymentView,
  type ReadingKind,
} from "@nutaveo/domain";
import type { Db } from "../db/client";
import { schema } from "../db/client";
import type { PaymentNotice } from "../payments/types";
import { buildRenewalEmail, type EmailSender } from "../email";

const { usageCounter, subscription, payment, creditLedger, webhookEvent, profile, user } = schema;
const DAY = 24 * 60 * 60 * 1000;
const column = { plate: usageCounter.plates, product: usageCounter.products } as const;

export async function userCountry(db: Db, userId: string): Promise<Country> {
  const [p] = await db.select({ country: profile.country }).from(profile).where(eq(profile.userId, userId));
  return isCountry(p?.country) ? p.country : defaultCountry;
}

async function activeSubscription(db: Db, userId: string, now = new Date()) {
  const [s] = await db.select().from(subscription).where(eq(subscription.userId, userId));
  return { row: s ?? null, active: Boolean(s && s.startsAt <= now && s.endsAt > now) };
}

export async function creditBalance(db: Db, userId: string): Promise<number> {
  const [r] = await db
    .select({ total: sql<number>`coalesce(sum(${creditLedger.delta}), 0)::int` })
    .from(creditLedger)
    .where(eq(creditLedger.userId, userId));
  return Number(r?.total ?? 0);
}

export async function billingState(db: Db, userId: string): Promise<BillingState> {
  const country = await userCountry(db, userId);
  const sub = await activeSubscription(db, userId);
  const [u] = await db.select().from(usageCounter).where(eq(usageCounter.userId, userId));
  const used = { plate: u?.plates ?? 0, product: u?.products ?? 0 };
  const pack = priceFor("credits", country);
  return {
    country,
    subscription: {
      active: sub.active,
      startsAt: sub.row?.startsAt.toISOString() ?? null,
      endsAt: sub.row?.endsAt.toISOString() ?? null,
    },
    demo: {
      plate: { used: used.plate, limit: DEMO_LIMITS.plate },
      product: { used: used.product, limit: DEMO_LIMITS.product },
    },
    canRead: {
      plate: sub.active || used.plate < DEMO_LIMITS.plate,
      product: sub.active || used.product < DEMO_LIMITS.product,
    },
    credits: await creditBalance(db, userId),
    offer: {
      methods: paymentMethodsByCountry[country],
      subscription: { ...priceFor("subscription", country), taxIncluded: markets[country].taxIncluded },
      creditPack: { credits: CREDITS.packSize, ...pack },
    },
  };
}

/**
 * Porta das leituras (Módulos 3 e 4). Chamar ANTES de ler: diz se pode.
 * Depois de uma leitura bem-sucedida, chamar `recordReading`.
 */
export async function canRead(db: Db, userId: string, kind: ReadingKind): Promise<boolean> {
  if ((await activeSubscription(db, userId)).active) return true;
  const [u] = await db.select().from(usageCounter).where(eq(usageCounter.userId, userId));
  const used = kind === "plate" ? (u?.plates ?? 0) : (u?.products ?? 0);
  return used < DEMO_LIMITS[kind];
}

/** Conta uma leitura grátis bem-sucedida. Assinantes não gastam demo. */
export async function recordReading(db: Db, userId: string, kind: ReadingKind): Promise<void> {
  if ((await activeSubscription(db, userId)).active) return;
  const col = column[kind];
  await db
    .insert(usageCounter)
    .values({ userId, plates: kind === "plate" ? 1 : 0, products: kind === "product" ? 1 : 0 })
    .onConflictDoUpdate({
      target: usageCounter.userId,
      // Nunca passa do limite, mesmo com duas leituras ao mesmo tempo.
      set: { [kind === "plate" ? "plates" : "products"]: sql`least(${col} + 1, ${DEMO_LIMITS[kind]})`, updatedAt: new Date() },
    });
}

/** Gasta créditos (agente de consulta). Devolve false se não houver saldo. */
export async function spendCredits(db: Db, userId: string, amount: number, reason: string): Promise<boolean> {
  if ((await creditBalance(db, userId)) < amount) return false;
  await db.insert(creditLedger).values({ userId, delta: -amount, reason });
  return true;
}

export function toPaymentView(p: typeof payment.$inferSelect): PaymentView {
  const display = p.display ? (JSON.parse(p.display) as Pick<PaymentView, "redirectUrl" | "multibanco" | "pix">) : {};
  return {
    id: p.id,
    kind: p.kind,
    method: p.method as PaymentView["method"],
    status: p.status,
    amountMinor: p.amountMinor,
    currency: p.currency as PaymentView["currency"],
    ...display,
    createdAt: p.createdAt.toISOString(),
  };
}

/**
 * Trata um aviso verificado do fornecedor.
 * Devolve os ids dos pagamentos que passaram a "pago" agora.
 */
export async function applyNotices(db: Db, provider: string, notices: PaymentNotice[], now = new Date()): Promise<string[]> {
  const newlyPaid: string[] = [];
  for (const n of notices) {
    // Mesmo aviso repetido: ignora.
    const inserted = await db
      .insert(webhookEvent)
      .values({ id: `${provider}:${n.eventId}`, provider })
      .onConflictDoNothing()
      .returning({ id: webhookEvent.id });
    if (inserted.length === 0) continue;

    const [p] = await db.select().from(payment).where(and(eq(payment.id, n.paymentId), eq(payment.provider, provider)));
    if (!p) {
      console.warn("aviso de pagamento desconhecido", provider, n.paymentId);
      continue;
    }

    if (n.status === "paid") {
      if (n.amountMinor !== p.amountMinor) {
        console.error("valor pago diferente do pedido", p.id, n.amountMinor, p.amountMinor);
        continue;
      }
      // Só passa de pendente (ou expirado/falhado, se pagou tarde) para pago uma vez.
      const updated = await db
        .update(payment)
        .set({ status: "paid", paidAt: now })
        .where(and(eq(payment.id, p.id), inArray(payment.status, ["pending", "failed", "expired"])))
        .returning({ id: payment.id });
      if (updated.length === 0 || !p.userId) continue;
      await grant(db, { ...p, paidAt: now }, now);
      newlyPaid.push(p.id);
    } else if (n.status === "failed" || n.status === "expired") {
      await db
        .update(payment)
        .set({ status: n.status })
        .where(and(eq(payment.id, p.id), eq(payment.status, "pending")));
    } else if (n.status === "refunded") {
      // Reembolso: regista; tirar o acesso fica para decisão manual no admin.
      await db.update(payment).set({ status: "refunded" }).where(eq(payment.id, p.id));
    }
  }
  return newlyPaid;
}

/** O que um pagamento pago dá: 1 ano de acesso + créditos, ou um pacote de créditos. */
async function grant(db: Db, p: typeof payment.$inferSelect, now: Date) {
  const userId = p.userId!;
  if (p.kind === "credits") {
    await db.insert(creditLedger).values({ userId, delta: CREDITS.packSize, reason: "pack", paymentId: p.id }).onConflictDoNothing();
    return;
  }
  const [s] = await db.select().from(subscription).where(eq(subscription.userId, userId));
  let startsAt: Date;
  let endsAt: Date;
  if (s && s.endsAt > now) {
    // Renovação antes do fim: soma um ano ao que já tinha.
    startsAt = s.startsAt;
    endsAt = new Date(s.endsAt.getTime() + SUBSCRIPTION_DAYS * DAY);
  } else {
    startsAt = p.waiverAccepted ? now : new Date(now.getTime() + WITHDRAWAL_DAYS * DAY);
    endsAt = new Date(startsAt.getTime() + SUBSCRIPTION_DAYS * DAY);
  }
  await db
    .insert(subscription)
    .values({ userId, startsAt, endsAt, updatedAt: now })
    .onConflictDoUpdate({ target: subscription.userId, set: { startsAt, endsAt, reminderDays: 0, updatedAt: now } });
  await db
    .insert(creditLedger)
    .values({ userId, delta: CREDITS.includedCredits, reason: "subscription", paymentId: p.id })
    .onConflictDoNothing();
}

/** Lembretes de renovação: 30, 7 e 1 dia antes de a assinatura acabar (decisão do Carlos). */
export const RENEWAL_REMINDER_DAYS = [30, 7, 1] as const;

/**
 * Corre uma vez por dia (tarefa agendada). Envia no máximo um lembrete por pessoa,
 * o mais próximo do fim, e nunca repete o mesmo.
 */
export async function sendRenewalReminders(db: Db, send: EmailSender, appOrigin: string, now = new Date()): Promise<number> {
  const horizon = new Date(now.getTime() + RENEWAL_REMINDER_DAYS[0] * DAY);
  const rows = await db
    .select({ s: subscription, email: user.email, name: user.name, locale: user.locale })
    .from(subscription)
    .innerJoin(user, eq(user.id, subscription.userId))
    .where(and(gt(subscription.endsAt, now), lte(subscription.endsAt, horizon), or(eq(subscription.reminderDays, 0), gt(subscription.reminderDays, 1))));
  let sent = 0;
  for (const { s, email, name, locale } of rows) {
    const daysLeft = (s.endsAt.getTime() - now.getTime()) / DAY;
    const stage = [...RENEWAL_REMINDER_DAYS].reverse().find((d) => daysLeft <= d)!;
    if (s.reminderDays !== 0 && s.reminderDays <= stage) continue;
    // Marca antes de enviar: se o envio falhar, não manda dois emails no dia seguinte.
    const marked = await db
      .update(subscription)
      .set({ reminderDays: stage })
      .where(and(eq(subscription.userId, s.userId), eq(subscription.reminderDays, s.reminderDays)))
      .returning({ userId: subscription.userId });
    if (marked.length === 0) continue;
    try {
      await send(buildRenewalEmail(email, name, Math.max(1, Math.ceil(daysLeft)), s.endsAt, appOrigin, locale));
      sent++;
    } catch (e) {
      console.error("lembrete falhou", s.userId, e);
    }
  }
  return sent;
}
