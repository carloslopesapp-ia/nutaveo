/**
 * Módulo 1: a Ana usa a demo até ao fim, paga a assinatura com MB WAY,
 * recebe 1 ano de acesso + créditos (a fatura é enviada pela Eupago).
 */
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { CONSENT_VERSIONS, CREDITS, DEMO_LIMITS, type BillingState, type PaymentView } from "@nutaveo/domain";
import * as schema from "../src/db/schema";
import type { Db } from "../src/db/client";
import { canRead, recordReading, sendRenewalReminders, spendCredits } from "../src/services/billing";
import type { Email } from "../src/email";
import { eupagoProvider } from "../src/payments/eupago";
import { hmacBase64 } from "../src/payments/hmac";
import { linkFrom, setup } from "./helpers";

const ana = { name: "Ana", email: "ana@example.com", password: "uma-frase-segura-123", locale: "pt-PT" };

async function signedInAna(country = "PT") {
  const ctx = await setup();
  const b = ctx.browser();
  await b.req("POST", "/auth/sign-up/email", ana);
  const url = new URL(linkFrom(ctx.outbox.at(-1)!));
  await b.req("GET", url.pathname + url.search);
  await b.req("POST", "/me/consents", { type: "terms", granted: true });
  await b.req("PUT", "/me/profile", {
    displayName: "Ana",
    birthYear: 1990,
    sex: null,
    country,
    heightCm: null,
    weightKg: null,
    activityLevel: null,
    diet: null,
  });
  const me = (await (await b.req("GET", "/me")).json()) as { user: { id: string } };
  return { ...ctx, b, userId: me.user.id, db: ctx.db as unknown as Db };
}

async function webhook(ctx: Awaited<ReturnType<typeof signedInAna>>, body: object, signature?: string) {
  const raw = JSON.stringify(body);
  return ctx.app.request(
    "/payments/webhook/fake",
    { method: "POST", headers: { "Content-Type": "application/json", "X-Signature": signature ?? (await ctx.payments.sign(raw)) }, body: raw },
    ctx.env,
  );
}

async function state(b: { req: (m: string, p: string, body?: unknown) => Promise<Response> }) {
  return (await (await b.req("GET", "/me/billing")).json()) as BillingState;
}

describe("demo", () => {
  it("dá 8 pratos e 16 produtos e depois fecha", async () => {
    const ctx = await signedInAna();
    let s = await state(ctx.b);
    expect(s.demo.plate).toEqual({ used: 0, limit: DEMO_LIMITS.plate });
    expect(s.canRead.plate).toBe(true);

    for (let i = 0; i < DEMO_LIMITS.plate; i++) {
      expect(await canRead(ctx.db, ctx.userId, "plate")).toBe(true);
      await recordReading(ctx.db, ctx.userId, "plate");
    }
    expect(await canRead(ctx.db, ctx.userId, "plate")).toBe(false);
    // Uma leitura a mais (ex.: duas ao mesmo tempo) nunca passa do limite.
    await recordReading(ctx.db, ctx.userId, "plate");
    s = await state(ctx.b);
    expect(s.demo.plate.used).toBe(DEMO_LIMITS.plate);
    expect(s.canRead.plate).toBe(false);
    // Os produtos têm contador próprio.
    expect(s.canRead.product).toBe(true);
  });

  it("sem sessão não há estado", async () => {
    const ctx = await setup();
    expect((await ctx.browser().req("GET", "/me/billing")).status).toBe(401);
  });
});

describe("pagamento da assinatura", () => {
  it("MB WAY: pendente até ao aviso, depois 1 ano + créditos", async () => {
    const ctx = await signedInAna();
    for (let i = 0; i < DEMO_LIMITS.plate; i++) await recordReading(ctx.db, ctx.userId, "plate");

    const res = await ctx.b.req("POST", "/me/billing/checkout", { kind: "subscription", method: "mbway", phone: "912 345 678", waiver: true });
    expect(res.status).toBe(201);
    const pay = (await res.json()) as PaymentView;
    expect(pay).toMatchObject({ status: "pending", amountMinor: 4990, currency: "EUR" });

    // Voltar à app não chega: continua bloqueado.
    expect((await state(ctx.b)).canRead.plate).toBe(false);

    // Aviso falso (assinatura errada): recusado.
    const fake = { eventId: "e1", paymentId: pay.id, status: "paid", amountMinor: 4990 };
    expect((await webhook(ctx, fake, "assinatura-falsa")).status).toBe(401);
    expect((await state(ctx.b)).subscription.active).toBe(false);

    // Aviso verdadeiro.
    expect((await webhook(ctx, fake)).status).toBe(200);
    const s = await state(ctx.b);
    expect(s.subscription.active).toBe(true);
    expect(s.canRead.plate).toBe(true);
    expect(s.credits).toBe(CREDITS.includedCredits);
    const days = (Date.parse(s.subscription.endsAt!) - Date.parse(s.subscription.startsAt!)) / 86_400_000;
    expect(days).toBe(365);

    // O mesmo aviso outra vez não dá mais nada.
    await webhook(ctx, fake);
    await webhook(ctx, { ...fake, eventId: "e2" });
    const again = await state(ctx.b);
    expect(again.subscription.endsAt).toBe(s.subscription.endsAt);
    expect(again.credits).toBe(CREDITS.includedCredits);

    const view = (await (await ctx.b.req("GET", `/me/billing/payments/${pay.id}`)).json()) as PaymentView;
    expect(view.status).toBe("paid");
  });

  it("valor diferente do pedido não desbloqueia", async () => {
    const ctx = await signedInAna();
    const pay = (await (await ctx.b.req("POST", "/me/billing/checkout", { kind: "subscription", method: "card", waiver: true })).json()) as PaymentView;
    expect(pay.redirectUrl).toMatch(/^https:/);
    await webhook(ctx, { eventId: "x", paymentId: pay.id, status: "paid", amountMinor: 100 });
    expect((await state(ctx.b)).subscription.active).toBe(false);
  });

  it("sem pedir para começar já, o acesso abre ao fim de 14 dias", async () => {
    const ctx = await signedInAna();
    const pay = (await (await ctx.b.req("POST", "/me/billing/checkout", { kind: "subscription", method: "multibanco", waiver: false })).json()) as PaymentView;
    expect(pay.multibanco?.entity).toBeTruthy();
    await webhook(ctx, { eventId: "m", paymentId: pay.id, status: "paid", amountMinor: 4990 });
    const s = await state(ctx.b);
    expect(s.subscription.active).toBe(false);
    expect((Date.parse(s.subscription.startsAt!) - Date.now()) / 86_400_000).toBeGreaterThan(13.9);
  });

  it("recusa métodos que não existem no país", async () => {
    const pt = await signedInAna("PT");
    expect((await pt.b.req("POST", "/me/billing/checkout", { kind: "subscription", method: "bizum", waiver: true })).status).toBe(400);
    expect((await pt.b.req("POST", "/me/billing/checkout", { kind: "subscription", method: "mbway", waiver: true })).status).toBe(400);
    const us = await signedInAna("US");
    expect((await state(us.b)).offer.methods).toEqual(["card"]);
    expect((await us.b.req("POST", "/me/billing/checkout", { kind: "subscription", method: "pix", waiver: true })).status).toBe(400);
  });

  it("os 5 países pagam com cartão, no preço e moeda de cada um", async () => {
    const expected = { PT: [4990, "EUR"], ES: [4990, "EUR"], BR: [14990, "BRL"], GB: [4299, "GBP"], US: [5499, "USD"] } as const;
    for (const [country, [amount, currency]] of Object.entries(expected)) {
      const ctx = await signedInAna(country);
      const pay = (await (await ctx.b.req("POST", "/me/billing/checkout", { kind: "subscription", method: "card", waiver: true })).json()) as PaymentView;
      expect(pay).toMatchObject({ method: "card", amountMinor: amount, currency });
    }
  });

  it("Brasil paga com Pix e recebe o código copia e cola", async () => {
    const br = await signedInAna("BR");
    const pay = (await (await br.b.req("POST", "/me/billing/checkout", { kind: "subscription", method: "pix", waiver: true })).json()) as PaymentView;
    expect(pay).toMatchObject({ method: "pix", amountMinor: 14990, currency: "BRL" });
    expect(pay.pix?.code).toBeTruthy();
    await webhook(br, { eventId: "pix", paymentId: pay.id, status: "paid", amountMinor: 14990 });
    expect((await state(br.b)).subscription.active).toBe(true);
  });

  it("Espanha paga com Bizum ao preço de Espanha", async () => {
    const es = await signedInAna("ES");
    const pay = (await (await es.b.req("POST", "/me/billing/checkout", { kind: "subscription", method: "bizum", waiver: true })).json()) as PaymentView;
    expect(pay).toMatchObject({ method: "bizum", amountMinor: 4990, currency: "EUR" });
  });
});

describe("créditos", () => {
  it("pacote só para assinantes; gastar desconta do saldo", async () => {
    const ctx = await signedInAna();
    expect((await ctx.b.req("POST", "/me/billing/checkout", { kind: "credits", method: "card", waiver: true })).status).toBe(403);

    const sub = (await (await ctx.b.req("POST", "/me/billing/checkout", { kind: "subscription", method: "card", waiver: true })).json()) as PaymentView;
    await webhook(ctx, { eventId: "s", paymentId: sub.id, status: "paid", amountMinor: 4990 });
    const pack = (await (await ctx.b.req("POST", "/me/billing/checkout", { kind: "credits", method: "card", waiver: true })).json()) as PaymentView;
    expect(pack.amountMinor).toBe(CREDITS.packPriceMinor.PT);
    await webhook(ctx, { eventId: "p", paymentId: pack.id, status: "paid", amountMinor: pack.amountMinor });
    expect((await state(ctx.b)).credits).toBe(CREDITS.includedCredits + CREDITS.packSize);

    expect(await spendCredits(ctx.db, ctx.userId, 1, "agent_question")).toBe(true);
    expect((await state(ctx.b)).credits).toBe(CREDITS.includedCredits + CREDITS.packSize - 1);
    expect(await spendCredits(ctx.db, ctx.userId, 10_000, "agent_question")).toBe(false);
  });

  it("apagar a conta apaga créditos mas guarda o pagamento anónimo (lei fiscal)", async () => {
    const ctx = await signedInAna();
    const sub = (await (await ctx.b.req("POST", "/me/billing/checkout", { kind: "subscription", method: "card", waiver: true })).json()) as PaymentView;
    await webhook(ctx, { eventId: "s", paymentId: sub.id, status: "paid", amountMinor: 4990 });
    expect((await ctx.b.req("DELETE", "/me", { confirm: "DELETE" })).status).toBe(200);
    const [p] = await ctx.db.select().from(schema.payment).where(eq(schema.payment.id, sub.id));
    expect(p?.userId).toBeNull();
    expect(await ctx.db.select().from(schema.creditLedger)).toHaveLength(0);
    expect(CONSENT_VERSIONS.terms).toBeTruthy();
  });
});

describe("Eupago", () => {
  const cfg = { apiKey: "k", webhookSecret: "segredo", sandbox: true };

  it("aceita aviso com assinatura certa e traduz o estado", async () => {
    const p = eupagoProvider(cfg);
    const raw = JSON.stringify({ transactions: { identifier: "pay_1", trid: 77, status: "Paid", amount: 49.9, method: "Mbway" } });
    const h = new Headers({ "X-Signature": await hmacBase64("segredo", raw) });
    expect(await p.parseWebhook(raw, h)).toEqual([{ eventId: "77:paid", paymentId: "pay_1", status: "paid", amountMinor: 4990 }]);
    expect(await p.parseWebhook(raw, new Headers({ "X-Signature": "x" }))).toBeNull();
  });

  it("MB WAY vai para o sandbox com a chave no cabeçalho", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const p = eupagoProvider({
      ...cfg,
      fetch: (async (url: string, init: RequestInit) => {
        calls.push({ url, init });
        return new Response(JSON.stringify({ transactionStatus: "Success", transactionID: "T1" }), { status: 201 });
      }) as unknown as typeof fetch,
    });
    const r = await p.create({
      paymentId: "pay_1",
      method: "mbway",
      amountMinor: 4990,
      currency: "EUR",
      phone: "912345678",
      returnUrl: "https://app.nutaveo.com",
      webhookUrl: "https://api.nutaveo.com/payments/webhook/eupago",
      locale: "pt-PT",
      customer: { name: "Ana", email: "ana@example.com", taxId: "123456789" },
    });
    expect(r.providerRef).toBe("T1");
    expect(calls[0]!.url).toBe("https://sandbox.eupago.pt/api/v1.02/mbway/create");
    expect((calls[0]!.init.headers as Record<string, string>).Authorization).toBe("ApiKey k");
    const sent = JSON.parse(calls[0]!.init.body as string);
    expect(sent.payment.amount).toEqual({ value: 49.9, currency: "EUR" });
    expect(sent.customer).toMatchObject({ notify: true, email: "ana@example.com", vat: "123456789" });
  });
});

describe("lembretes de renovação", () => {
  it("envia 30, 7 e 1 dia antes, uma vez cada, no idioma da pessoa", async () => {
    const ctx = await signedInAna();
    const pay = (await (await ctx.b.req("POST", "/me/billing/checkout", { kind: "subscription", method: "card", waiver: true })).json()) as PaymentView;
    await webhook(ctx, { eventId: "r", paymentId: pay.id, status: "paid", amountMinor: 4990 });
    const endsAt = Date.parse((await state(ctx.b)).subscription.endsAt!);
    const at = (daysBefore: number) => new Date(endsAt - daysBefore * 86_400_000);
    const sent: Email[] = [];
    const send = async (e: Email) => {
      sent.push(e);
    };
    const run = (d: number) => sendRenewalReminders(ctx.db, send, "https://app.nutaveo.com", at(d));

    expect(await run(40)).toBe(0);
    expect(await run(29.5)).toBe(1);
    expect(sent[0]!.subject).toBe("A tua assinatura Nutaveo acaba daqui a 30 dias");
    expect(sent[0]!.text).toContain("https://app.nutaveo.com/?renew=1");
    expect(await run(28)).toBe(0); // não repete
    expect(await run(6.5)).toBe(1);
    expect(await run(0.5)).toBe(1);
    expect(await run(0.2)).toBe(0);
    expect(sent).toHaveLength(3);
  });
});
