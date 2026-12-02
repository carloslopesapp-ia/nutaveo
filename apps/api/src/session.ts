import { createMiddleware } from "hono/factory";
import type { AppEnv } from "./context";

/** Porta de entrada: sem sessão válida, 401. */
export const requireSession = createMiddleware<AppEnv>(async (c, next) => {
  const result = await c.var.auth.api.getSession({ headers: c.req.raw.headers });
  if (!result) return c.json({ error: "unauthorized" }, 401);
  c.set("userId", result.user.id);
  await next();
});
