/**
 * Percurso completo da Maria: criar conta → confirmar email → consentimentos →
 * perfil → saúde → exportar → retirar consentimento → apagar conta.
 */
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { CONSENT_VERSIONS } from "@nutaveo/domain";
import * as schema from "../src/db/schema";
import { linkFrom, setup } from "./helpers";

const maria = { name: "Maria", email: "maria@example.com", password: "uma-frase-segura-123", locale: "pt-PT" };

async function signedInMaria() {
  const ctx = await setup();
  const b = ctx.browser();
  const signUp = await b.req("POST", "/auth/sign-up/email", maria);
  expect(signUp.status).toBe(200);
  const url = new URL(linkFrom(ctx.outbox.at(-1)!));
  const verify = await b.req("GET", url.pathname + url.search);
  expect([200, 302]).toContain(verify.status);
  return { ...ctx, b };
}

describe("login", () => {
  it("cria conta, exige confirmação de email e envia email no idioma certo", async () => {
    const ctx = await setup();
    const b = ctx.browser();
    const res = await b.req("POST", "/auth/sign-up/email", { ...maria, locale: "es-ES" });
    expect(res.status).toBe(200);
    expect(ctx.outbox).toHaveLength(1);
    expect(ctx.outbox[0]!.subject).toBe("Confirma tu correo en Nutaveo");

    // Sem confirmar, não entra.
    const signIn = await b.req("POST", "/auth/sign-in/email", { email: maria.email, password: maria.password });
    expect(signIn.status).toBe(403);
    expect((await b.req("GET", "/me")).status).toBe(401);
  });

  it("depois de confirmar o email, fica com sessão", async () => {
    const { b } = await signedInMaria();
    const me = await b.req("GET", "/me");
    expect(me.status).toBe(200);
    const body = (await me.json()) as { user: { emailVerified: boolean }; termsAccepted: boolean };
    expect(body.user.emailVerified).toBe(true);
    expect(body.termsAccepted).toBe(false);
  });

  it("palavra-passe errada é recusada", async () => {
    const { browser } = await signedInMaria();
    const other = browser();
    const res = await other.req("POST", "/auth/sign-in/email", { email: maria.email, password: "errada-errada-1" });
    expect(res.status).toBe(401);
  });

  it("recupera a palavra-passe por email", async () => {
    const ctx = await signedInMaria();
    const other = ctx.browser();
    await other.req("POST", "/auth/request-password-reset", { email: maria.email, redirectTo: "http://localhost:5173/reset" });
    const mail = ctx.outbox.at(-1)!;
    expect(mail.subject).toBe("Recuperar a palavra-passe da Nutaveo");
    const res = await other.req("GET", new URL(linkFrom(mail)).pathname + new URL(linkFrom(mail)).search);
    const location = res.headers.get("location")!;
    const token = new URL(location).searchParams.get("token")!;
    const reset = await other.req("POST", "/auth/reset-password", { token, newPassword: "outra-frase-segura-456" });
    expect(reset.status).toBe(200);
    const signIn = await other.req("POST", "/auth/sign-in/email", { email: maria.email, password: "outra-frase-segura-456" });
    expect(signIn.status).toBe(200);
    // A sessão antiga foi revogada.
    expect((await ctx.b.req("GET", "/me")).status).toBe(401);
  });
});

describe("perfil, saúde e RGPD", () => {
  it("sem Termos aceites não grava perfil", async () => {
    const { b } = await signedInMaria();
    const res = await b.req("PUT", "/me/profile", { displayName: "Maria" });
    expect(res.status).toBe(403);
  });

  it("percurso completo", async () => {
    const { b, db } = await signedInMaria();
    const userId = ((await (await b.req("GET", "/me")).json()) as { user: { id: string } }).user.id;

    expect((await b.req("POST", "/me/consents", { type: "terms", granted: true })).status).toBe(200);

    // Menor de 16 é recusado.
    const young = await b.req("PUT", "/me/profile", {
      displayName: "Maria", birthYear: new Date().getUTCFullYear() - 12, sex: "female", country: "PT",
      heightCm: 165, weightKg: 60, activityLevel: "moderate", diet: "omnivore",
    });
    expect(young.status).toBe(400);

    const profile = {
      displayName: "Maria", birthYear: 1985, sex: "female", country: "PT",
      heightCm: 165, weightKg: 62.5, activityLevel: "moderate", diet: "omnivore",
    };
    expect((await b.req("PUT", "/me/profile", profile)).status).toBe(200);
    expect(await (await b.req("GET", "/me/profile")).json()).toEqual(profile);
    expect(((await (await b.req("GET", "/me")).json()) as { profileComplete: boolean }).profileComplete).toBe(true);

    // Saúde sem consentimento: recusado.
    const health = { conditions: ["diabetes_type2"], allergies: ["peanuts", "milk"] };
    expect((await b.req("PUT", "/me/health", health)).status).toBe(403);

    // Com consentimento: grava cifrado.
    const consents = await (await b.req("POST", "/me/consents", { type: "health_data", granted: true })).json();
    expect(consents).toMatchObject({ health_data: { granted: true, current: true, version: CONSENT_VERSIONS.health_data } });
    expect((await b.req("PUT", "/me/health", health)).status).toBe(200);
    expect(await (await b.req("GET", "/me/health")).json()).toEqual(health);
    const [row] = await db.select().from(schema.healthProfile).where(eq(schema.healthProfile.userId, userId));
    expect(row!.ciphertext).not.toContain("diabetes");

    // Valores desconhecidos são recusados.
    expect((await b.req("PUT", "/me/health", { conditions: ["cancro"], allergies: [] })).status).toBe(400);

    // Exportar: inclui tudo, com a saúde decifrada.
    const exp = await b.req("GET", "/me/export");
    expect(exp.headers.get("content-disposition")).toContain("attachment");
    const data = (await exp.json()) as Record<string, unknown>;
    expect(data.profile).toEqual(profile);
    expect(data.health).toEqual(health);
    expect((data.consents as unknown[]).length).toBe(2);
    expect(JSON.stringify(data)).not.toContain("password");

    // Retirar consentimento de saúde apaga os dados de saúde.
    await b.req("POST", "/me/consents", { type: "health_data", granted: false });
    expect(await db.select().from(schema.healthProfile).where(eq(schema.healthProfile.userId, userId))).toHaveLength(0);
    expect((await b.req("GET", "/me/health")).status).toBe(403);

    // Apagar conta: exige confirmação e apaga tudo.
    expect((await b.req("DELETE", "/me", {})).status).toBe(400);
    expect((await b.req("DELETE", "/me", { confirm: "DELETE" })).status).toBe(200);
    for (const table of [schema.user, schema.session, schema.account, schema.profile, schema.consent]) {
      expect(await db.select().from(table)).toHaveLength(0);
    }
    const logs = await db.select().from(schema.auditLog);
    expect(logs.length).toBeGreaterThan(0);
    expect(logs.every((l) => l.userId === null)).toBe(true);
    expect((await b.req("GET", "/me")).status).toBe(401);
  });
});
