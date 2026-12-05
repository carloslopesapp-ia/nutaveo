/**
 * Painel admin (admin.nutaveo.com). Só para emails em ADMIN_EMAILS (ver ../admin.ts).
 *
 * GET    /admin/me                           { email, name } (serve para o painel saber se pode entrar)
 * GET    /admin/media/:kind                  conteúdos de um tipo e que molduras já têm ficheiro
 * PUT    /admin/media/:kind/:slug/:slot      corpo binário (image/webp|jpeg ou video/mp4|webm); substitui o anterior
 * DELETE /admin/media/:kind/:slug/:slot      tira o ficheiro da moldura
 *
 * kind = recipes | exercises | waste. Cada ação fica no registo (audit_log).
 * Os exercícios vêm da base de dados (painel > Exercícios); receitas e desperdício ainda vêm do código.
 */
import { Hono } from "hono";
import { MEDIA_LIMITS, isMediaKind, mediaFormats, mediaKey, mediaKeys, mediaSlots, mediaSlugs, type AdminMediaResponse, type MediaKind } from "@nutaveo/domain";
import { requireAdmin } from "../admin";
import type { AppEnv } from "../context";
import { auditLog, exercise, user } from "../db/schema";
import { asc, eq } from "drizzle-orm";

export const admin = new Hono<AppEnv & { Variables: { adminEmail: string } }>();
admin.use("*", requireAdmin);

admin.get("/me", async (c) => {
  const [u] = await c.var.db.select({ name: user.name }).from(user).where(eq(user.id, c.var.userId));
  return c.json({ email: c.var.adminEmail, name: u?.name ?? "" });
});

/** Os conteúdos de um tipo (os exercícios estão na base de dados). */
async function slugsOf(c: { var: AppEnv["Variables"] }, kind: MediaKind): Promise<string[]> {
  if (kind !== "exercises") return mediaSlugs(kind);
  const rows = await c.var.db.select({ slug: exercise.slug }).from(exercise).orderBy(asc(exercise.position), asc(exercise.slug));
  return rows.map((r) => r.slug);
}

admin.get("/media/:kind", async (c) => {
  const kind = c.req.param("kind");
  if (!isMediaKind(kind)) return c.json({ error: "not_found" }, 404);
  const slots = Object.keys(mediaSlots[kind]);
  const items = await Promise.all(
    (await slugsOf(c, kind)).map(async (slug) => {
      const entries = await Promise.all(
        slots.map(async (slot) => {
          const found = await Promise.all(mediaKeys(kind, slug, slot).map((k) => c.var.photos.exists(k)));
          return [slot, found.some(Boolean)] as const;
        }),
      );
      return { slug, slots: Object.fromEntries(entries) };
    }),
  );
  return c.json({ kind, items } satisfies AdminMediaResponse);
});

/** Confirma tipo, conteúdo e moldura. Devolve null se não existir. */
async function target(c: { var: AppEnv["Variables"] }, kind: string, slug: string, slot: string): Promise<{ kind: MediaKind; type: "image" | "video" } | null> {
  if (!isMediaKind(kind) || !(await slugsOf(c, kind)).includes(slug)) return null;
  const type = mediaSlots[kind][slot];
  return type ? { kind, type } : null;
}

/** Confirma pelos primeiros bytes que o ficheiro é mesmo do formato dito (não basta o Content-Type). */
function looksLike(bytes: Uint8Array, contentType: string): boolean {
  const at = (i: number, s: string) => [...s].every((ch, j) => bytes[i + j] === ch.charCodeAt(0));
  switch (contentType) {
    case "image/jpeg":
      return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case "image/webp":
      return at(0, "RIFF") && at(8, "WEBP");
    case "video/mp4":
      return at(4, "ftyp");
    case "video/webm":
      return bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
    default:
      return false;
  }
}

admin.put("/media/:kind/:slug/:slot", async (c) => {
  const { kind, slug, slot } = c.req.param();
  const t = await target(c, kind, slug, slot);
  if (!t) return c.json({ error: "not_found" }, 404);
  const contentType = (c.req.header("Content-Type") ?? "").split(";")[0]!.trim().toLowerCase();
  const ext = mediaFormats[t.type][contentType];
  if (!ext) return c.json({ error: "unsupported_type" }, 415);
  const declared = Number(c.req.header("Content-Length") ?? "0");
  if (declared > MEDIA_LIMITS[t.type]) return c.json({ error: "too_large" }, 413);
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (bytes.length === 0) return c.json({ error: "empty" }, 400);
  if (bytes.length > MEDIA_LIMITS[t.type]) return c.json({ error: "too_large" }, 413);
  if (!looksLike(bytes, contentType)) return c.json({ error: "unsupported_type" }, 415);

  const key = mediaKey(t.kind, slug, slot, ext);
  // Tira os outros formatos da mesma moldura, senão a app podia continuar a mostrar o antigo (ex.: .webp antes de .jpg).
  await c.var.photos.delete(mediaKeys(t.kind, slug, slot).filter((k) => k !== key));
  await c.var.photos.put(key, bytes, contentType);
  await c.var.db.insert(auditLog).values({ userId: c.var.userId, action: `admin.media.put:${key}` });
  return c.json({ ok: true, key });
});

admin.delete("/media/:kind/:slug/:slot", async (c) => {
  const { kind, slug, slot } = c.req.param();
  const t = await target(c, kind, slug, slot);
  if (!t) return c.json({ error: "not_found" }, 404);
  await c.var.photos.delete(mediaKeys(t.kind, slug, slot));
  await c.var.db.insert(auditLog).values({ userId: c.var.userId, action: `admin.media.delete:${t.kind}/${slug}/${slot}` });
  return c.json({ ok: true });
});
