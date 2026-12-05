/**
 * A API montada, sem depender de onde corre.
 * Em produção (index.ts) usa Neon + email da Cloudflare; nos testes usa PGlite + emails em memória.
 */
import { Hono } from "hono";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import { locales } from "@nutaveo/i18n";
import type { AppEnv } from "./context";
import type { Auth } from "./auth";
import type { Db } from "./db/client";
import { me } from "./routes/me";
import { market } from "./routes/market";
import { billing, webhooks } from "./routes/billing";
import type { PaymentProvider } from "./payments/types";
import type { PlateVision } from "./vision/types";
import type { PhotoStore } from "./storage/photos";
import { plates } from "./routes/plates";
import { products } from "./routes/products";
import { foods, foodFavorites } from "./routes/foods";
import { interests, shopping, supermarkets } from "./routes/lists";
import { recipeImages, recipesRoutes } from "./routes/recipes";
import { exerciseMedia, exercisesRoutes, planRoutes } from "./routes/exercises";
import { wasteMedia, wasteRoutes } from "./routes/waste";
import { admin } from "./routes/admin";
import type { ProductVision } from "./vision/products";
import type { ProductCatalog } from "./catalog/openfoodfacts";
import type { ImageGenerator } from "./ai/images";
import type { CostEstimator } from "./ai/cost";
import { adminRecipes } from "./routes/adminRecipes";
import { adminExercises } from "./routes/adminExercises";

export type Deps = {
  db: Db;
  auth: Auth;
  healthKey: string;
  allowedOrigins: string[];
  payments: PaymentProvider | null;
  appOrigin: string;
  apiOrigin: string;
  vision: PlateVision | null;
  photos: PhotoStore;
  productVision: ProductVision | null;
  catalog: ProductCatalog;
  /** Emails com acesso ao painel admin (em minúsculas). */
  adminEmails: string[];
  imageGen?: ImageGenerator | null;
  costEstimator?: CostEstimator | null;
};

export function createApp<E extends object>(makeDeps: (env: E) => Deps) {
  const app = new Hono<AppEnv & { Bindings: E }>();
  const cache = new WeakMap<object, Deps>();

  // Prepara base de dados e login uma vez por "env" (um por Worker em produção).
  app.use("*", async (c, next) => {
    let deps = cache.get(c.env);
    if (!deps) {
      deps = makeDeps(c.env);
      cache.set(c.env, deps);
    }
    c.set("db", deps.db);
    c.set("auth", deps.auth);
    c.set("healthKey", deps.healthKey);
    c.set("payments", deps.payments);
    c.set("appOrigin", deps.appOrigin);
    c.set("apiOrigin", deps.apiOrigin);
    c.set("vision", deps.vision);
    c.set("photos", deps.photos);
    c.set("productVision", deps.productVision);
    c.set("catalog", deps.catalog);
    c.set("adminEmails", deps.adminEmails);
    c.set("imageGen", deps.imageGen ?? null);
    c.set("costEstimator", deps.costEstimator ?? null);
    return cors({ origin: deps.allowedOrigins, credentials: true, allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"] })(
      c,
      next,
    );
  });
  // As imagens das receitas são públicas e a app (outro endereço) mostra-as com <img>: ficam fora da regra "same-origin".
  const secure = secureHeaders();
  app.use("*", (c, next) => (c.req.path.startsWith("/recipes/") || c.req.path.startsWith("/exercises/") || c.req.path.startsWith("/waste/") || /^\/admin\/recipes\/[^/]+\/image$/.test(c.req.path) ? next() : secure(c, next)));
  app.use("/admin/*", async (c, next) => {
    await next();
    c.header("Cache-Control", "no-store");
  });
  app.use("/me/*", async (c, next) => {
    await next();
    c.header("Cache-Control", "no-store");
  });

  app.get("/", (c) => c.json({ name: "Nutaveo API", status: "ok" }));
  app.get("/health", (c) => c.json({ status: "ok", locales, time: new Date().toISOString() }));

  app.on(["GET", "POST"], "/auth/*", (c) => c.var.auth.handler(c.req.raw));
  app.route("/me/billing", billing);
  app.route("/me/plates", plates);
  app.route("/me/products", products);
  app.route("/me/supermarkets", supermarkets);
  app.route("/me/interests", interests);
  app.route("/me/shopping", shopping);
  app.route("/me/recipes", recipesRoutes);
  app.route("/me/exercises", exercisesRoutes);
  app.route("/me/exercise-plan", planRoutes);
  app.route("/me/waste", wasteRoutes);
  app.route("/me/foods/favorites", foodFavorites);
  app.route("/me", me);
  app.route("/admin", admin);
  app.route("/admin", adminRecipes);
  app.route("/admin", adminExercises);
  app.route("/payments", webhooks);
  app.route("/market", market);
  app.route("/foods", foods);
  app.route("/recipes", recipeImages);
  app.route("/exercises", exerciseMedia);
  app.route("/waste", wasteMedia);

  app.notFound((c) => c.json({ error: "not_found" }, 404));
  app.onError((err, c) => {
    console.error(err);
    return c.json({ error: "server_error" }, 500);
  });
  return app;
}
