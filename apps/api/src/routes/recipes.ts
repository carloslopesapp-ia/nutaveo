/**
 * Módulo 5: receitas.
 *
 * GET /me/recipes                   lista (com marcas, preço do país, energia por porção)
 * GET /me/recipes/:slug             receita completa (nutrientes por ingrediente, conselhos do perfil)
 * PUT /me/recipes/:slug/state       { favorite?, liked?, toTry? }
 * GET /recipes/:slug/image          imagem da receita (pública, guardada no R2 em recipes/<slug>.webp|jpg)
 *
 * Os dados de saúde nunca saem da API: só servem para calcular os avisos (como no Módulo 3).
 */
import { Hono, type Context } from "hono";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { recipeBySlug, recipes } from "@nutaveo/domain";
import type { AppEnv } from "../context";
import { schema } from "../db/client";
import { requireSession } from "../session";
import { userCountry } from "../services/billing";
import { healthIfConsented } from "../services/plates";
import { loadRecipeFoods, recipeStates, saveRecipeState, toRecipeSummary, toRecipeView, type RecipeContext } from "../services/recipes";

const { profile } = schema;

async function context(c: Context<AppEnv>): Promise<RecipeContext> {
  const { db, userId, healthKey } = c.var;
  const [country, foods, states, health, [p]] = await Promise.all([
    userCountry(db, userId),
    loadRecipeFoods(db),
    recipeStates(db, userId),
    healthIfConsented(db, healthKey, userId),
    db.select({ diet: profile.diet }).from(profile).where(eq(profile.userId, userId)),
  ]);
  return { country, foods, states, health, diet: p?.diet ?? null };
}

export const recipesRoutes = new Hono<AppEnv>();
recipesRoutes.use("*", requireSession);

recipesRoutes.get("/", async (c) => {
  const ctx = await context(c);
  return c.json({ recipes: recipes.map((r) => toRecipeSummary(r, ctx)), usedHealthData: ctx.health !== null });
});

recipesRoutes.get("/:slug", async (c) => {
  const def = recipeBySlug(c.req.param("slug"));
  if (!def) return c.json({ error: "not_found" }, 404);
  return c.json(toRecipeView(def, await context(c)));
});

const statePatch = z.object({ favorite: z.boolean().optional(), liked: z.boolean().optional(), toTry: z.boolean().optional() });

recipesRoutes.put("/:slug/state", async (c) => {
  const def = recipeBySlug(c.req.param("slug"));
  if (!def) return c.json({ error: "not_found" }, 404);
  const parsed = statePatch.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success || Object.keys(parsed.data).length === 0) return c.json({ error: "invalid" }, 400);
  return c.json(await saveRecipeState(c.var.db, c.var.userId, def.slug, parsed.data));
});

/** Imagens: iguais para toda a gente, por isso públicas e com cache (a app usa <img src>). */
export const recipeImages = new Hono<AppEnv>();
// A app vive noutro endereço e mostra a imagem com <img>: sem isto o browser bloqueia-a (e o 404 também).
recipeImages.use("*", async (c, next) => {
  await next();
  c.header("Cross-Origin-Resource-Policy", "cross-origin");
});

recipeImages.get("/:slug/image", async (c) => {
  const def = recipeBySlug(c.req.param("slug"));
  if (!def) return c.json({ error: "not_found" }, 404);
  for (const ext of ["webp", "jpg"]) {
    const file = await c.var.photos.get(`recipes/${def.slug}.${ext}`);
    if (file) return new Response(file.body, { headers: { "Content-Type": file.type, "Cache-Control": "public, max-age=86400" } });
  }
  return c.json({ error: "not_found" }, 404);
});
