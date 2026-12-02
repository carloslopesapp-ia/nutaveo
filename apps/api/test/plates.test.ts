/**
 * Módulo 3: a Ana fotografa o bacalhau com batatas.
 * A IA (simulada) diz o que está no prato; as regras da Nutaveo dão o conselho pelo perfil.
 */
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { DEMO_LIMITS, PLATE_LIMITS, adviseForPlate, type BillingState, type PlateReadingSummary, type PlateReadingView } from "@nutaveo/domain";
import * as schema from "../src/db/schema";
import type { Db } from "../src/db/client";
import { expireOldPhotos } from "../src/services/plates";
import { fakeVision, samplePlate } from "../src/vision/fake";
import type { PlateVision } from "../src/vision/types";
import { linkFrom, setup } from "./helpers";

const ana = { name: "Ana", email: "ana@example.com", password: "uma-frase-segura-123", locale: "pt-PT" };

async function signedIn(opts: { vision?: PlateVision | null; diet?: string | null } = {}) {
  const ctx = await setup({ vision: opts.vision });
  const b = ctx.browser();
  await b.req("POST", "/auth/sign-up/email", ana);
  const url = new URL(linkFrom(ctx.outbox.at(-1)!));
  await b.req("GET", url.pathname + url.search);
  await b.req("POST", "/me/consents", { type: "terms", granted: true });
  await b.req("PUT", "/me/profile", {
    displayName: "Ana", birthYear: 1970, sex: null, country: "PT", heightCm: null, weightKg: null, activityLevel: null, diet: opts.diet ?? null,
  });
  const me = (await (await b.req("GET", "/me")).json()) as { user: { id: string } };
  return { ...ctx, b, userId: me.user.id, db: ctx.db as unknown as Db };
}

describe("leitura de prato", () => {
  it("lê o prato, guarda a foto e gasta uma leitura da demo", async () => {
    const ctx = await signedIn();
    const res = await ctx.b.upload("/me/plates");
    expect(res.status).toBe(201);
    const r = (await res.json()) as PlateReadingView;
    expect(r.foods.map((f) => f.name)).toEqual(["Bacalhau cozido", "Batata cozida", "Grão-de-bico", "Azeite"]);
    expect(r.totals.energyKcal).toBe(550);
    expect(r.totals.saltG).toBe(2.3);
    expect(r.hasPhoto).toBe(true);
    expect(r.usedHealthData).toBe(false);
    // Sem perfil de saúde: conselho geral (sal alto), sem palavras de diabetes.
    expect(r.advice.map((a) => a.code)).toContain("salt_high");
    expect(r.advice.map((a) => a.code)).not.toContain("diabetes_carbs");
    expect(ctx.photos.files.size).toBe(1);

    const billing = (await (await ctx.b.req("GET", "/me/billing")).json()) as BillingState;
    expect(billing.demo.plate.used).toBe(1);

    const photo = await ctx.b.req("GET", `/me/plates/${r.id}/photo`);
    expect(photo.status).toBe(200);
    expect(photo.headers.get("Content-Type")).toBe("image/jpeg");
  });

  it("usa o perfil de saúde só com consentimento (diabetes e hipertensão)", async () => {
    const ctx = await signedIn();
    await ctx.b.req("POST", "/me/consents", { type: "health_data", granted: true });
    await ctx.b.req("PUT", "/me/health", { conditions: ["diabetes_type2", "hypertension"], allergies: ["fish"] });
    const r = (await (await ctx.b.upload("/me/plates")).json()) as PlateReadingView;
    const codes = r.advice.map((a) => a.code);
    expect(r.usedHealthData).toBe(true);
    expect(codes[0]).toBe("allergy");
    expect(codes).toEqual(expect.arrayContaining(["diabetes_balance", "hypertension_salt"]));
    expect(codes).not.toContain("salt_high");

    // Retira o consentimento: os conselhos voltam a ser gerais (nada de saúde guardado na leitura).
    await ctx.b.req("POST", "/me/consents", { type: "health_data", granted: false });
    const again = (await (await ctx.b.req("GET", `/me/plates/${r.id}`)).json()) as PlateReadingView;
    expect(again.usedHealthData).toBe(false);
    expect(again.advice.map((a) => a.code)).not.toContain("allergy");
  });

  it("nunca envia dados pessoais à IA, só a foto e o idioma", async () => {
    const seen: unknown[] = [];
    const vision: PlateVision = { model: "spy", analyze: async (...args) => (seen.push(args), samplePlate) };
    const ctx = await signedIn({ vision });
    await ctx.b.req("POST", "/me/consents", { type: "health_data", granted: true });
    await ctx.b.req("PUT", "/me/health", { conditions: ["diabetes_type1"], allergies: [] });
    await ctx.b.upload("/me/plates");
    const json = JSON.stringify(seen, (_k, v) => (v instanceof Uint8Array ? "<bytes>" : v));
    expect(json).toBe(JSON.stringify([[{ bytes: "<bytes>", type: "image/jpeg" }, "pt-PT"]]));
  });

  it("foto que não é comida: não guarda nem gasta a demo", async () => {
    const ctx = await signedIn({ vision: fakeVision(() => ({ isFood: false, confidence: "high", foods: [] })) });
    const res = await ctx.b.upload("/me/plates");
    expect(res.status).toBe(422);
    expect(ctx.photos.files.size).toBe(0);
    const billing = (await (await ctx.b.req("GET", "/me/billing")).json()) as BillingState;
    expect(billing.demo.plate.used).toBe(0);
  });

  it("IA em falha ou sem chave: erro claro e a demo fica igual", async () => {
    const broken = await signedIn({ vision: fakeVision(() => Promise.reject(new Error("timeout"))) });
    expect((await broken.b.upload("/me/plates")).status).toBe(502);
    const off = await signedIn({ vision: null });
    expect((await off.b.upload("/me/plates")).status).toBe(503);
  });

  it("recusa ficheiros que não são imagem ou grandes demais", async () => {
    const ctx = await signedIn();
    expect((await ctx.b.upload("/me/plates", new Uint8Array([1]), "application/pdf")).status).toBe(415);
    expect((await ctx.b.upload("/me/plates", new Uint8Array(PLATE_LIMITS.maxPhotoBytes + 1))).status).toBe(413);
  });

  it("a demo fecha ao fim de 8 pratos", async () => {
    const ctx = await signedIn();
    for (let i = 0; i < DEMO_LIMITS.plate; i++) expect((await ctx.b.upload("/me/plates")).status).toBe(201);
    const res = await ctx.b.upload("/me/plates");
    expect(res.status).toBe(402);
    expect(await res.json()).toEqual({ error: "demo_exhausted" });
  });

  it("assinantes têm um limite diário contra abusos", async () => {
    const ctx = await signedIn();
    const now = new Date();
    await ctx.db.insert(schema.subscription).values({ userId: ctx.userId, startsAt: now, endsAt: new Date(now.getTime() + 864e5 * 365) });
    const rows = Array.from({ length: PLATE_LIMITS.dailyForSubscribers }, (_, i) => ({
      id: `plt_${i}`, userId: ctx.userId, foods: "[]", confidence: "high", model: "fake",
    }));
    await ctx.db.insert(schema.plateReading).values(rows);
    const res = await ctx.b.upload("/me/plates");
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: "daily_limit" });
  });

  it("corrigir as gramas recalcula os nutrientes; 0 tira o alimento", async () => {
    const ctx = await signedIn();
    const r = (await (await ctx.b.upload("/me/plates")).json()) as PlateReadingView;
    const res = await ctx.b.req("PATCH", `/me/plates/${r.id}`, { grams: [75, 200, 0, 10] });
    const fixed = (await res.json()) as PlateReadingView;
    expect(fixed.foods.map((f) => f.grams)).toEqual([75, 200, 10]);
    expect(fixed.totals.energyKcal).toBe(80 + 170 + 90);
    expect((await ctx.b.req("PATCH", `/me/plates/${r.id}`, { grams: [1] })).status).toBe(400);
  });

  it("histórico, apagar uma leitura e apagar tudo", async () => {
    const ctx = await signedIn();
    const a = (await (await ctx.b.upload("/me/plates")).json()) as PlateReadingView;
    await ctx.b.upload("/me/plates");
    let list = (await (await ctx.b.req("GET", "/me/plates")).json()) as PlateReadingSummary[];
    expect(list).toHaveLength(2);
    expect(list[0]!.foods[0]).toBe("Bacalhau cozido");
    await ctx.b.req("DELETE", `/me/plates/${a.id}`);
    expect(ctx.photos.files.size).toBe(1);
    await ctx.b.req("DELETE", "/me/plates");
    list = (await (await ctx.b.req("GET", "/me/plates")).json()) as PlateReadingSummary[];
    expect(list).toHaveLength(0);
    expect(ctx.photos.files.size).toBe(0);
  });

  it("outra pessoa não vê as leituras da Ana", async () => {
    const ctx = await signedIn();
    const r = (await (await ctx.b.upload("/me/plates")).json()) as PlateReadingView;
    const rui = ctx.browser();
    await rui.req("POST", "/auth/sign-up/email", { ...ana, name: "Rui", email: "rui@example.com" });
    const url = new URL(linkFrom(ctx.outbox.at(-1)!));
    await rui.req("GET", url.pathname + url.search);
    expect((await rui.req("GET", `/me/plates/${r.id}`)).status).toBe(404);
    expect((await rui.req("GET", `/me/plates/${r.id}/photo`)).status).toBe(404);
  });

  it("RGPD: exportar inclui as leituras; apagar a conta apaga as fotos", async () => {
    const ctx = await signedIn();
    await ctx.b.upload("/me/plates");
    const data = (await (await ctx.b.req("GET", "/me/export")).json()) as { plateReadings: unknown[] };
    expect(data.plateReadings).toHaveLength(1);
    await ctx.b.req("DELETE", "/me", { confirm: "DELETE" });
    expect(ctx.photos.files.size).toBe(0);
    expect(await ctx.db.select().from(schema.plateReading)).toHaveLength(0);
  });

  it("as fotos apagam-se aos 30 dias; o texto fica", async () => {
    const ctx = await signedIn();
    const r = (await (await ctx.b.upload("/me/plates")).json()) as PlateReadingView;
    expect(await expireOldPhotos(ctx.db, ctx.photos, new Date(Date.now() + 29 * 864e5))).toBe(0);
    expect(await expireOldPhotos(ctx.db, ctx.photos, new Date(Date.now() + 31 * 864e5))).toBe(1);
    expect(ctx.photos.files.size).toBe(0);
    const [row] = await ctx.db.select().from(schema.plateReading).where(eq(schema.plateReading.id, r.id));
    expect(row!.photoKey).toBeNull();
    const again = (await (await ctx.b.req("GET", `/me/plates/${r.id}`)).json()) as PlateReadingView;
    expect(again.hasPhoto).toBe(false);
    expect(again.foods).toHaveLength(4);
  });
});

describe("regras de conselho", () => {
  const base = { analysis: samplePlate, diet: null, health: null } as const;

  it("vegetariano: avisa que o prato tem peixe, sem julgar", () => {
    const advice = adviseForPlate({ ...base, diet: "vegetarian" });
    expect(advice.find((a) => a.code === "diet_conflict")?.params).toEqual({ diet: "vegetarian", foods: "Bacalhau cozido" });
  });

  it("celíaco e intolerância à lactose", () => {
    const analysis = { ...samplePlate, foods: [{ ...samplePlate.foods[1]!, name: "Pão", allergens: ["gluten", "milk"] as ("gluten" | "milk")[] }] };
    const codes = adviseForPlate({ analysis, diet: null, health: { conditions: ["celiac_disease", "lactose_intolerance"], allergies: [] } }).map((a) => a.code);
    expect(codes).toEqual(expect.arrayContaining(["celiac_gluten", "lactose_milk"]));
  });

  it("pontos a favor aparecem depois dos de atenção", () => {
    const advice = adviseForPlate(base);
    const levels = advice.map((a) => a.level);
    expect(levels.indexOf("good")).toBeGreaterThan(levels.lastIndexOf("attention"));
    expect(advice.map((a) => a.code)).toEqual(expect.arrayContaining(["fiber_good", "protein_good"]));
  });
});
