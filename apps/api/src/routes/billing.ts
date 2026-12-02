/**
 * Módulo 1: demo, pagamentos e créditos.
 *
 * GET  /me/billing                 contadores da demo, assinatura, créditos e oferta do país
 * POST /me/billing/checkout        começar um pagamento (assinatura ou pacote de créditos)
 * GET  /me/billing/payments/:id    estado de um pagamento (a app pergunta até ficar pago)
 * GET  /me/billing/payments        histórico de pagamentos
 * POST /payments/webhook/:provider aviso do fornecedor (Eupago). Só isto desbloqueia.
 */
import { Hono } from "hono";
import { and, desc, eq } from "drizzle-orm";
import { paymentMethodsByCountry, priceFor } from "@nutaveo/domain";
import type { AppEnv } from "../context";
import { schema } from "../db/client";
import { requireSession } from "../session";
import { checkoutInput } from "../validation";
import { applyNotices, billingState, toPaymentView, userCountry } from "../services/billing";

const { payment, user } = schema;

export const billing = new Hono<AppEnv>();
billing.use("*", requireSession);

billing.get("/", async (c) => c.json(await billingState(c.var.db, c.var.userId)));

billing.post("/checkout", async (c) => {
  const { db, userId } = c.var;
  const provider = c.var.payments;
  if (!provider) return c.json({ error: "payments_unavailable" }, 503);
  const parsed = checkoutInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "invalid", issues: parsed.error.issues }, 400);
  const input = parsed.data;

  const country = await userCountry(db, userId);
  if (!paymentMethodsByCountry[country].includes(input.method)) return c.json({ error: "method_unavailable" }, 400);
  if (input.method === "mbway" && !input.phone) return c.json({ error: "phone_required" }, 400);
  if (input.kind === "credits" && !(await billingState(db, userId)).subscription.active) {
    return c.json({ error: "subscription_required" }, 403);
  }

  const [u] = await db.select({ locale: user.locale, name: user.name, email: user.email }).from(user).where(eq(user.id, userId));
  const price = priceFor(input.kind, country);
  const id = `pay_${crypto.randomUUID().replace(/-/g, "")}`;
  await db.insert(payment).values({
    id,
    userId,
    kind: input.kind,
    provider: provider.name,
    method: input.method,
    country,
    amountMinor: price.amountMinor,
    currency: price.currency,
    waiverAccepted: input.waiver,
    taxId: input.taxId ?? null,
  });

  try {
    const result = await provider.create({
      paymentId: id,
      method: input.method,
      amountMinor: price.amountMinor,
      currency: price.currency,
      phone: input.phone,
      returnUrl: `${c.var.appOrigin}/?payment=${id}`,
      webhookUrl: `${c.var.apiOrigin}/payments/webhook/${provider.name}`,
      locale: u?.locale ?? "pt-PT",
      // A Eupago emite e envia a fatura: precisa do nome, email e NIF (opcional).
      customer: { name: u?.name ?? "", email: u?.email ?? "", taxId: input.taxId ?? null },
    });
    const display = JSON.stringify({ redirectUrl: result.redirectUrl, multibanco: result.multibanco, pix: result.pix });
    const [row] = await db
      .update(payment)
      .set({ providerRef: result.providerRef, display })
      .where(eq(payment.id, id))
      .returning();
    return c.json(toPaymentView(row!), 201);
  } catch (e) {
    console.error("checkout falhou", id, e);
    await db.update(payment).set({ status: "failed" }).where(eq(payment.id, id));
    return c.json({ error: "provider_error" }, 502);
  }
});

billing.get("/payments", async (c) => {
  const rows = await c.var.db.select().from(payment).where(eq(payment.userId, c.var.userId)).orderBy(desc(payment.createdAt)).limit(50);
  return c.json(rows.map(toPaymentView));
});

billing.get("/payments/:id", async (c) => {
  const [row] = await c.var.db
    .select()
    .from(payment)
    .where(and(eq(payment.id, c.req.param("id")), eq(payment.userId, c.var.userId)));
  if (!row) return c.json({ error: "not_found" }, 404);
  return c.json(toPaymentView(row));
});

/** Avisos dos fornecedores. Públicos, mas só valem com assinatura HMAC correta. */
export const webhooks = new Hono<AppEnv>();

webhooks.post("/webhook/:provider", async (c) => {
  const provider = c.var.payments;
  if (!provider || provider.name !== c.req.param("provider")) return c.json({ error: "not_found" }, 404);
  const raw = await c.req.text();
  const notices = await provider.parseWebhook(raw, c.req.raw.headers);
  if (notices === null) return c.json({ error: "invalid_signature" }, 401);
  await applyNotices(c.var.db, provider.name, notices);
  return c.json({ ok: true });
});
