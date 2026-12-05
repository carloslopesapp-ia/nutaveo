/** Painel admin, fase 1: só emails autorizados entram; imagens e vídeos vão para as molduras certas no R2. */
import { describe, expect, it } from "vitest";
import { mediaSlugs, type AdminMediaResponse } from "@nutaveo/domain";
import { linkFrom, setup } from "./helpers";

const carlos = { name: "Carlos", email: "Admin@Example.com", password: "uma-frase-segura-123", locale: "pt-PT" };
const ana = { name: "Ana", email: "ana@example.com", password: "uma-frase-segura-123", locale: "pt-PT" };

const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const webp = new Uint8Array([...new TextEncoder().encode("RIFF"), 0, 0, 0, 0, ...new TextEncoder().encode("WEBPVP8 ")]);
const mp4 = new Uint8Array([0, 0, 0, 0x18, ...new TextEncoder().encode("ftypmp42"), 0, 0]);

async function signIn(ctx: Awaited<ReturnType<typeof setup>>, who: typeof ana) {
  const b = ctx.browser();
  await b.req("POST", "/auth/sign-up/email", who);
  const link = new URL(linkFrom(ctx.outbox.at(-1)!));
  await b.req("GET", link.pathname + link.search);
  return b;
}

const put = (b: Awaited<ReturnType<typeof signIn>>, path: string, bytes: Uint8Array, type: string) => b.req("PUT", path, undefined, { bytes, type });

describe("painel admin", () => {
  it("sem sessão: 401; utilizador normal: 403; admin (email em qualquer caixa): entra", async () => {
    const ctx = await setup({ adminEmails: ["admin@example.com"] });
    expect((await ctx.browser().req("GET", "/admin/me")).status).toBe(401);
    const a = await signIn(ctx, ana);
    expect((await a.req("GET", "/admin/me")).status).toBe(403);
    expect((await put(a, `/admin/media/recipes/${mediaSlugs("recipes")[0]}/image`, jpg, "image/jpeg")).status).toBe(403);
    const c = await signIn(ctx, carlos);
    const me = await c.req("GET", "/admin/me");
    expect(me.status).toBe(200);
    expect(me.headers.get("Cache-Control")).toBe("no-store");
    expect(await me.json()).toEqual({ email: "admin@example.com", name: "Carlos" });
  });

  it("carrega, substitui e apaga a imagem de uma receita; a rota pública mostra-a", async () => {
    const ctx = await setup({ adminEmails: ["admin@example.com"] });
    const c = await signIn(ctx, carlos);
    const slug = mediaSlugs("recipes")[0]!;

    let list = (await (await c.req("GET", "/admin/media/recipes")).json()) as AdminMediaResponse;
    expect(list.items).toHaveLength(mediaSlugs("recipes").length);
    expect(list.items.find((i) => i.slug === slug)!.slots).toEqual({ image: false });

    expect((await put(c, `/admin/media/recipes/${slug}/image`, webp, "image/webp")).status).toBe(200);
    expect(ctx.photos.files.has(`recipes/${slug}.webp`)).toBe(true);
    // Trocar para .jpg tira o .webp (senão a app continuava a mostrar o antigo).
    expect((await put(c, `/admin/media/recipes/${slug}/image`, jpg, "image/jpeg")).status).toBe(200);
    expect(ctx.photos.files.has(`recipes/${slug}.webp`)).toBe(false);
    const pub = await ctx.browser().req("GET", `/recipes/${slug}/image`);
    expect(pub.status).toBe(200);
    expect(pub.headers.get("Content-Type")).toBe("image/jpeg");

    list = (await (await c.req("GET", "/admin/media/recipes")).json()) as AdminMediaResponse;
    expect(list.items.find((i) => i.slug === slug)!.slots).toEqual({ image: true });

    expect((await c.req("DELETE", `/admin/media/recipes/${slug}/image`)).status).toBe(200);
    expect((await ctx.browser().req("GET", `/recipes/${slug}/image`)).status).toBe(404);
  });

  it("vídeo de exercício e imagens antes/depois do desperdício vão para as chaves que a app lê", async () => {
    const ctx = await setup({ adminEmails: ["admin@example.com"] });
    const c = await signIn(ctx, carlos);
    const ex = mediaSlugs("exercises")[0]!;
    const w = mediaSlugs("waste")[0]!;
    expect((await put(c, `/admin/media/exercises/${ex}/video`, mp4, "video/mp4")).status).toBe(200);
    expect((await put(c, `/admin/media/waste/${w}/before`, jpg, "image/jpeg")).status).toBe(200);
    expect(ctx.photos.files.has(`exercises/${ex}.mp4`)).toBe(true);
    expect(ctx.photos.files.has(`waste/${w}-before.jpg`)).toBe(true);
    expect((await ctx.browser().req("GET", `/waste/${w}/before`)).status).toBe(200);
    const list = (await (await c.req("GET", "/admin/media/exercises")).json()) as AdminMediaResponse;
    expect(list.items.find((i) => i.slug === ex)!.slots).toEqual({ image: false, image2: false, image3: false, image4: false, image5: false, video: true });
  });

  it("recusa formato errado, ficheiro disfarçado, moldura ou conteúdo inexistente", async () => {
    const ctx = await setup({ adminEmails: ["admin@example.com"] });
    const c = await signIn(ctx, carlos);
    const slug = mediaSlugs("recipes")[0]!;
    expect((await put(c, `/admin/media/recipes/${slug}/image`, jpg, "image/png")).status).toBe(415);
    expect((await put(c, `/admin/media/recipes/${slug}/image`, mp4, "image/jpeg")).status).toBe(415);
    expect((await put(c, `/admin/media/recipes/${slug}/image`, mp4, "video/mp4")).status).toBe(415);
    expect((await put(c, `/admin/media/recipes/${slug}/video`, mp4, "video/mp4")).status).toBe(404);
    expect((await put(c, `/admin/media/recipes/nao-existe/image`, jpg, "image/jpeg")).status).toBe(404);
    expect((await c.req("GET", "/admin/media/users")).status).toBe(404);
    expect(ctx.photos.files.size).toBe(0);
  });
});
