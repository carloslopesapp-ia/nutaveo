/**
 * Rotas da conta do utilizador (/me). Todas exigem sessão iniciada.
 *
 * GET    /me            estado da conta (consentimentos, perfil completo?)
 * GET    /me/profile    perfil pessoal e corporal
 * PUT    /me/profile
 * GET    /me/health     dados de saúde (exige consentimento "health_data")
 * PUT    /me/health
 * DELETE /me/health
 * GET    /me/consents   estado atual de cada consentimento
 * POST   /me/consents   dar ou retirar um consentimento
 * GET    /me/export     descarregar todos os meus dados (RGPD, art. 15 e 20), incl. leituras de prato
 * DELETE /me            apagar a conta (RGPD, art. 17)
 */
import { Hono } from "hono";
import { asc, desc, eq } from "drizzle-orm";
import { isLocale } from "@nutaveo/i18n";
import { CONSENT_VERSIONS, consentTypes, isCountry, type ConsentState, type ConsentType, type HealthData, type MeResponse, type Profile } from "@nutaveo/domain";
import type { AppEnv } from "../context";
import { schema } from "../db/client";
import { decryptJson, encryptJson } from "../crypto";
import { consentInput, healthInput, profileInput } from "../validation";

const { profile, healthProfile, consent, auditLog, user, session, account, plateReading, productReading, supermarket, interestItem, shoppingItem, recipeState, foodFavorite, exerciseFavorite, exercisePlan, wasteScan } = schema;

export const me = new Hono<AppEnv>();

// Porta de entrada: sem sessão válida, 401.
me.use("*", async (c, next) => {
  const result = await c.var.auth.api.getSession({ headers: c.req.raw.headers });
  if (!result) return c.json({ error: "unauthorized" }, 401);
  c.set("userId", result.user.id);
  await next();
});

async function consentState(c: { var: AppEnv["Variables"] }, userId: string): Promise<ConsentState> {
  const rows = await c.var.db
    .select()
    .from(consent)
    .where(eq(consent.userId, userId))
    .orderBy(desc(consent.createdAt), desc(consent.id));
  const state = {} as ConsentState;
  for (const type of consentTypes) {
    const last = rows.find((r) => r.type === type);
    const granted = last?.granted ?? false;
    state[type] = { granted, version: last?.version ?? null, current: granted && last?.version === CONSENT_VERSIONS[type] };
  }
  return state;
}

async function audit(c: { var: AppEnv["Variables"] }, userId: string | null, action: string) {
  await c.var.db.insert(auditLog).values({ userId, action });
}

function toProfile(row: typeof profile.$inferSelect | undefined): Profile {
  return {
    displayName: row?.displayName ?? null,
    birthYear: row?.birthYear ?? null,
    sex: row?.sex ?? null,
    country: (row?.country as Profile["country"]) ?? null,
    heightCm: row?.heightCm ?? null,
    weightKg: row?.weightKg ?? null,
    activityLevel: row?.activityLevel ?? null,
    diet: row?.diet ?? null,
  };
}

/** Os Termos (versão atual) têm de estar aceites para usar perfil e saúde. */
async function requireTerms(c: { var: AppEnv["Variables"] }, userId: string) {
  const s = await consentState(c, userId);
  return s.terms.current;
}

me.get("/", async (c) => {
  const userId = c.var.userId;
  const [u] = await c.var.db.select().from(user).where(eq(user.id, userId));
  const [p] = await c.var.db.select().from(profile).where(eq(profile.userId, userId));
  const consents = await consentState(c, userId);
  const body: MeResponse = {
    user: { id: u!.id, name: u!.name, email: u!.email, emailVerified: u!.emailVerified, locale: u!.locale },
    country: isCountry(p?.country) ? p.country : null,
    consents,
    termsAccepted: consents.terms.current,
    profileComplete: Boolean(p?.birthYear && p.country),
  };
  return c.json(body);
});

me.get("/profile", async (c) => {
  const [row] = await c.var.db.select().from(profile).where(eq(profile.userId, c.var.userId));
  return c.json(toProfile(row));
});

me.put("/profile", async (c) => {
  const userId = c.var.userId;
  if (!(await requireTerms(c, userId))) return c.json({ error: "terms_required" }, 403);
  const parsed = profileInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "invalid", issues: parsed.error.issues }, 400);
  const values = { ...parsed.data, updatedAt: new Date() };
  await c.var.db
    .insert(profile)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: profile.userId, set: values });
  return c.json(toProfile({ userId, ...values }));
});

me.put("/locale", async (c) => {
  const body = (await c.req.json().catch(() => null)) as { locale?: string } | null;
  if (!body?.locale || !isLocale(body.locale)) return c.json({ error: "invalid" }, 400);
  await c.var.db.update(user).set({ locale: body.locale, updatedAt: new Date() }).where(eq(user.id, c.var.userId));
  return c.json({ locale: body.locale });
});

me.get("/health", async (c) => {
  const userId = c.var.userId;
  const consents = await consentState(c, userId);
  if (!consents.health_data.current) return c.json({ error: "health_consent_required" }, 403);
  const [row] = await c.var.db.select().from(healthProfile).where(eq(healthProfile.userId, userId));
  const data: HealthData = row
    ? await decryptJson<HealthData>(c.var.healthKey, userId, row.ciphertext)
    : { conditions: [], allergies: [] };
  return c.json(data);
});

me.put("/health", async (c) => {
  const userId = c.var.userId;
  const consents = await consentState(c, userId);
  if (!consents.terms.current) return c.json({ error: "terms_required" }, 403);
  if (!consents.health_data.current) return c.json({ error: "health_consent_required" }, 403);
  const parsed = healthInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "invalid", issues: parsed.error.issues }, 400);
  const data: HealthData = {
    conditions: [...new Set(parsed.data.conditions)],
    allergies: [...new Set(parsed.data.allergies)],
  };
  const ciphertext = await encryptJson(c.var.healthKey, userId, data);
  const now = new Date();
  await c.var.db
    .insert(healthProfile)
    .values({ userId, ciphertext, updatedAt: now })
    .onConflictDoUpdate({ target: healthProfile.userId, set: { ciphertext, updatedAt: now } });
  await audit(c, userId, "health.update");
  return c.json(data);
});

me.delete("/health", async (c) => {
  await c.var.db.delete(healthProfile).where(eq(healthProfile.userId, c.var.userId));
  await audit(c, c.var.userId, "health.delete");
  return c.json({ ok: true });
});

me.get("/consents", async (c) => c.json(await consentState(c, c.var.userId)));

me.post("/consents", async (c) => {
  const userId = c.var.userId;
  const parsed = consentInput.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "invalid" }, 400);
  const type = parsed.data.type as ConsentType;
  const { granted } = parsed.data;
  await c.var.db.insert(consent).values({ userId, type, granted, version: CONSENT_VERSIONS[type] });
  // Retirar o consentimento de saúde apaga logo os dados de saúde.
  if (type === "health_data" && !granted) {
    await c.var.db.delete(healthProfile).where(eq(healthProfile.userId, userId));
  }
  await audit(c, userId, `consent.${type}.${granted ? "grant" : "withdraw"}`);
  return c.json(await consentState(c, userId));
});

me.get("/export", async (c) => {
  const userId = c.var.userId;
  const db = c.var.db;
  const [u] = await db.select().from(user).where(eq(user.id, userId));
  const [p] = await db.select().from(profile).where(eq(profile.userId, userId));
  const [h] = await db.select().from(healthProfile).where(eq(healthProfile.userId, userId));
  const consents = await db
    .select({ type: consent.type, version: consent.version, granted: consent.granted, createdAt: consent.createdAt })
    .from(consent)
    .where(eq(consent.userId, userId))
    .orderBy(asc(consent.createdAt), asc(consent.id));
  const sessions = await db
    .select({ createdAt: session.createdAt, expiresAt: session.expiresAt, ipAddress: session.ipAddress, userAgent: session.userAgent })
    .from(session)
    .where(eq(session.userId, userId));
  const accounts = await db
    .select({ providerId: account.providerId, createdAt: account.createdAt })
    .from(account)
    .where(eq(account.userId, userId));
  const activity = await db
    .select({ action: auditLog.action, createdAt: auditLog.createdAt })
    .from(auditLog)
    .where(eq(auditLog.userId, userId))
    .orderBy(asc(auditLog.createdAt));
  const plates = await db
    .select({ id: plateReading.id, foods: plateReading.foods, confidence: plateReading.confidence, model: plateReading.model, createdAt: plateReading.createdAt, photoKey: plateReading.photoKey })
    .from(plateReading)
    .where(eq(plateReading.userId, userId))
    .orderBy(asc(plateReading.createdAt));
  // Módulo 4: supermercado.
  const productRows = await db.select().from(productReading).where(eq(productReading.userId, userId)).orderBy(asc(productReading.createdAt));
  const supermarketRows = await db.select({ id: supermarket.id, name: supermarket.name }).from(supermarket).where(eq(supermarket.userId, userId));
  const interestRows = await db.select().from(interestItem).where(eq(interestItem.userId, userId)).orderBy(asc(interestItem.createdAt));
  const shoppingRows = await db
    .select({ text: shoppingItem.text, done: shoppingItem.done, interestId: shoppingItem.interestId, createdAt: shoppingItem.createdAt })
    .from(shoppingItem)
    .where(eq(shoppingItem.userId, userId))
    .orderBy(asc(shoppingItem.createdAt));
  const recipeRows = await db
    .select({ recipe: recipeState.slug, favorite: recipeState.favorite, liked: recipeState.liked, toTry: recipeState.toTry, updatedAt: recipeState.updatedAt })
    .from(recipeState)
    .where(eq(recipeState.userId, userId))
    .orderBy(asc(recipeState.updatedAt));
  // Módulo 9: exercícios favoritos e plano.
  const exerciseFavoriteRows = await db
    .select({ exercise: exerciseFavorite.slug, createdAt: exerciseFavorite.createdAt })
    .from(exerciseFavorite)
    .where(eq(exerciseFavorite.userId, userId))
    .orderBy(asc(exerciseFavorite.createdAt));
  const exercisePlanRows = await db
    .select({ date: exercisePlan.date, exercise: exercisePlan.slug, done: exercisePlan.done })
    .from(exercisePlan)
    .where(eq(exercisePlan.userId, userId))
    .orderBy(asc(exercisePlan.date), asc(exercisePlan.id));
  const wasteScanRows = await db
    .select({ id: wasteScan.id, createdAt: wasteScan.createdAt, items: wasteScan.items, suggestions: wasteScan.suggestions })
    .from(wasteScan)
    .where(eq(wasteScan.userId, userId))
    .orderBy(asc(wasteScan.createdAt));
  // Módulo 6: favoritos do dicionário.
  const favoriteRows = await db
    .select({ source: foodFavorite.source, code: foodFavorite.code, createdAt: foodFavorite.createdAt })
    .from(foodFavorite)
    .where(eq(foodFavorite.userId, userId))
    .orderBy(asc(foodFavorite.createdAt));
  await audit(c, userId, "account.export");
  const data = {
    exportedAt: new Date().toISOString(),
    account: { id: u!.id, name: u!.name, email: u!.email, emailVerified: u!.emailVerified, locale: u!.locale, createdAt: u!.createdAt },
    profile: toProfile(p),
    health: h ? await decryptJson<HealthData>(c.var.healthKey, userId, h.ciphertext) : null,
    consents,
    loginMethods: accounts,
    sessions,
    activity,
    // Módulo 3: as fotos descarregam-se uma a uma em /me/plates/<id>/photo enquanto existirem (30 dias).
    plateReadings: plates.map((p) => ({
      id: p.id,
      createdAt: p.createdAt,
      foods: JSON.parse(p.foods) as unknown,
      confidence: p.confidence,
      aiModel: p.model,
      photo: p.photoKey ? `${c.var.apiOrigin}/me/plates/${p.id}/photo` : null,
    })),
    productReadings: productRows.map((r) => ({
      id: r.id,
      createdAt: r.createdAt,
      kind: r.kind,
      name: r.name,
      brand: r.brand,
      barcode: r.barcode,
      source: r.source,
      per100g: JSON.parse(r.per100g) as unknown,
      ingredients: r.ingredients,
      allergens: JSON.parse(r.allergens) as unknown,
      additives: JSON.parse(r.additives) as unknown,
      expiry: r.expiryDate ? { date: r.expiryDate, kind: r.expiryKind } : null,
      aiModel: r.model,
      photo: r.photoKey ? `${c.var.apiOrigin}/me/products/${r.id}/photo` : null,
    })),
    supermarkets: supermarketRows,
    interests: interestRows.map((i) => ({
      id: i.id,
      name: i.name,
      priceMinor: i.priceMinor,
      currency: i.currency,
      supermarketId: i.supermarketId,
      createdAt: i.createdAt,
      photo: i.photoKey ? `${c.var.apiOrigin}/me/interests/${i.id}/photo` : null,
    })),
    shoppingList: shoppingRows,
    recipeMarks: recipeRows,
    exerciseFavorites: exerciseFavoriteRows,
    exercisePlan: exercisePlanRows,
    wasteScans: wasteScanRows.map((r) => ({ id: r.id, createdAt: r.createdAt, items: JSON.parse(r.items), suggestions: r.suggestions ? JSON.parse(r.suggestions) : null })),
    foodFavorites: favoriteRows,
  };
  c.header("Content-Disposition", `attachment; filename="nutaveo-dados-${new Date().toISOString().slice(0, 10)}.json"`);
  c.header("Cache-Control", "no-store");
  return c.json(data);
});

me.delete("/", async (c) => {
  const userId = c.var.userId;
  const body = (await c.req.json().catch(() => null)) as { confirm?: string } | null;
  if (body?.confirm !== "DELETE") return c.json({ error: "confirmation_required" }, 400);
  // O registo fica anónimo (user_id passa a null pela regra "set null").
  await audit(c, userId, "account.delete");
  // Fotos dos pratos, produtos e interesses no R2 (as linhas na base de dados vão em cascata).
  await c.var.photos.deleteUser(userId);
  // Apaga o utilizador; sessões, contas, perfil, saúde e consentimentos vão em cascata.
  await c.var.db.delete(user).where(eq(user.id, userId));
  // Links de recuperação de palavra-passe pendentes guardam o id do utilizador.
  await c.var.db.delete(schema.verification).where(eq(schema.verification.value, userId));
  return c.json({ ok: true });
});
