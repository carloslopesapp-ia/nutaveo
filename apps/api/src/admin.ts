/**
 * Porta do painel admin. Duas fechaduras:
 * 1. Cloudflare Access à frente de admin.nutaveo.com (só o Carlos chega ao painel);
 * 2. aqui na API: sessão válida, email confirmado e incluído no segredo ADMIN_EMAILS.
 * Mesmo que alguém chame a API diretamente, sem a 2.ª fechadura recebe 403.
 */
import { createMiddleware } from "hono/factory";
import type { AppEnv } from "./context";

export function parseAdminEmails(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export const requireAdmin = createMiddleware<AppEnv & { Variables: { adminEmail: string } }>(async (c, next) => {
  const result = await c.var.auth.api.getSession({ headers: c.req.raw.headers });
  if (!result) return c.json({ error: "unauthorized" }, 401);
  const email = result.user.email.toLowerCase();
  if (!result.user.emailVerified || !c.var.adminEmails.includes(email)) return c.json({ error: "forbidden" }, 403);
  c.set("userId", result.user.id);
  c.set("adminEmail", email);
  await next();
});
