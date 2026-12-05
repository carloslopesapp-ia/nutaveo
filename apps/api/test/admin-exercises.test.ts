/** Painel admin: exercícios na base de dados (Módulo 9). A app só vê os publicados. */
import { describe, expect, it } from "vitest";
import { exercises as staticExercises, type AdminEquipment, type AdminExercise, type AdminExerciseCategory, type AdminExerciseListItem, type ExercisesResponse } from "@nutaveo/domain";
import { linkFrom, setup } from "./helpers";

const carlos = { name: "Carlos", email: "admin@example.com", password: "uma-frase-segura-123", locale: "pt-PT" };
const webp = new Uint8Array([...new TextEncoder().encode("RIFF"), 0, 0, 0, 0, ...new TextEncoder().encode("WEBP"), 1, 2]);

async function admin() {
  const ctx = await setup({ adminEmails: ["admin@example.com"] });
  const b = ctx.browser();
  await b.req("POST", "/auth/sign-up/email", carlos);
  const link = new URL(linkFrom(ctx.outbox.at(-1)!));
  await b.req("GET", link.pathname + link.search);
  await b.req("POST", "/me/consents", { type: "terms", granted: true });
  const json = async <T>(method: string, path: string, body?: unknown) => {
    const res = await b.req(method, path, body);
    return { status: res.status, body: (await res.json().catch(() => null)) as T };
  };
  return { ctx, b, json };
}

const full = (ex: AdminExercise, patch: Partial<AdminExercise> = {}) => {
  const { categoryId, equipment, ages, level, place, sets, measure, amount, restSec, perSide, status, texts } = { ...ex, ...patch };
  return { categoryId, equipment, ages, level, place, sets, measure, amount, restSec, perSide, status, texts };
};

describe("exercícios no painel", () => {
  it("os 36 exercícios e as 7 categorias vieram para a base de dados, publicados", async () => {
    const a = await admin();
    const cats = await a.json<{ categories: AdminExerciseCategory[] }>("GET", "/admin/exercise-categories");
    expect(cats.body.categories).toHaveLength(7);
    expect(cats.body.categories.reduce((n, c) => n + c.exerciseCount, 0)).toBe(staticExercises.length);
    const list = await a.json<{ exercises: AdminExerciseListItem[] }>("GET", "/admin/exercises");
    expect(list.body.exercises).toHaveLength(staticExercises.length);
    expect(list.body.exercises.every((e) => e.status === "published" && e.missingLocales.length === 0)).toBe(true);
    const plank = await a.json<{ exercises: AdminExerciseListItem[] }>("GET", "/admin/exercises?q=prancha");
    expect(plank.body.exercises.map((e) => e.slug)).toContain("plank");
    const chair = await a.json<{ exercises: AdminExerciseListItem[] }>("GET", "/admin/exercises?equipment=chair&age=a65_plus");
    expect(chair.body.exercises.length).toBeGreaterThan(0);
    expect(chair.body.exercises.every((e) => e.equipment.includes("chair") && e.ages.includes("a65_plus"))).toBe(true);
  });

  it("criar, editar, publicar só com os 5 idiomas, e a app passa a ver", async () => {
    const a = await admin();
    const created = await a.json<{ id: string }>("POST", "/admin/exercises", { slug: "wall-sit", categoryId: "excat_legs", title: "Cadeira na parede" });
    expect(created.status).toBe(200);
    expect((await a.json("POST", "/admin/exercises", { slug: "wall-sit", categoryId: "excat_legs", title: "x" })).status).toBe(409);
    // não pode parecer o nome de uma imagem extra de outro exercício
    expect((await a.json("POST", "/admin/exercises", { slug: "squat-2", categoryId: "excat_legs", title: "x" })).status).toBe(400);
    const ex = (await a.json<AdminExercise>("GET", `/admin/exercises/${created.body.id}`)).body;
    expect(ex.status).toBe("draft");
    expect(ex.texts["pt-PT"]!.title).toBe("Cadeira na parede");

    // rascunho não aparece na app
    let app = (await a.json<ExercisesResponse>("GET", "/me/exercises?locale=es-ES")).body;
    expect(app.exercises.some((e) => e.slug === "wall-sit")).toBe(false);

    // publicar sem os 5 idiomas: recusa e diz quais faltam
    const half = await a.json<{ error: string; missing: string[] }>("PUT", `/admin/exercises/${ex.id}`, full(ex, { status: "published" }));
    expect(half.status).toBe(422);
    expect(half.body.missing).toContain("es-ES");

    const text = (title: string) => ({ title, summary: "Resumo", steps: ["Passo 1", " ", "Passo 2"], tips: ["Respira"], benefits: ["Pernas mais fortes", ""], care: "" });
    const texts = { "pt-PT": text("Cadeira na parede"), "pt-BR": text("Cadeirinha"), "es-ES": text("Sentadilla en pared"), "en-GB": text("Wall sit"), "en-US": text("Wall sit") };
    const ok = await a.json("PUT", `/admin/exercises/${ex.id}`, full(ex, { texts, status: "published", measure: "seconds", amount: 30, equipment: ["none", "chair"], perSide: false }));
    expect(ok.status).toBe(200);
    const saved = (await a.json<AdminExercise>("GET", `/admin/exercises/${ex.id}`)).body;
    expect(saved.equipment).toEqual(["chair"]);
    expect(saved.texts["es-ES"]!.steps).toEqual(["Passo 1", "Passo 2"]);

    app = (await a.json<ExercisesResponse>("GET", "/me/exercises?locale=es-ES")).body;
    const mine = app.exercises.find((e) => e.slug === "wall-sit")!;
    expect(mine.text.title).toBe("Sentadilla en pared");
    expect(mine.seconds).toBe(30);
    expect(mine.category).toBe("legs");
    expect(mine.text.tips).toEqual(["Respira"]);
    expect(mine.text.benefits).toEqual(["Pernas mais fortes"]);
    expect(app.categories.find((c) => c.slug === "legs")!.name).toBeTruthy();

    // favoritos e plano aceitam o novo
    expect((await a.b.req("PUT", "/me/exercises/wall-sit/favorite", { favorite: true })).status).toBe(200);

    // números fora do limite são recusados
    expect((await a.json("PUT", `/admin/exercises/${ex.id}`, full(saved, { measure: "reps", amount: 500 }))).status).toBe(400);

    // imagem pelo mesmo caminho dos outros exercícios
    expect((await a.b.req("PUT", "/admin/media/exercises/wall-sit/image", undefined, { bytes: webp, type: "image/webp" })).status).toBe(200);
    expect((await a.json<AdminExercise>("GET", `/admin/exercises/${ex.id}`)).body.hasImage).toBe(true);
    expect((await a.b.req("GET", "/exercises/wall-sit/image")).status).toBe(200);
    // até 5 imagens: a 2.ª tem a sua moldura
    expect((await a.b.req("GET", "/exercises/wall-sit/image2")).status).toBe(404);
    expect((await a.b.req("PUT", "/admin/media/exercises/wall-sit/image2", undefined, { bytes: webp, type: "image/webp" })).status).toBe(200);
    expect((await a.b.req("GET", "/exercises/wall-sit/image2")).status).toBe(200);
    expect((await a.json<AdminExercise>("GET", `/admin/exercises/${ex.id}`)).body.media).toMatchObject({ image: true, image2: true, image3: false, video: false });

    // apagar tira ficheiros, favoritos e a ficha
    expect((await a.json("DELETE", `/admin/exercises/${ex.id}`)).status).toBe(200);
    expect((await a.b.req("GET", "/exercises/wall-sit/image")).status).toBe(404);
    expect((await a.b.req("GET", "/exercises/wall-sit/image2")).status).toBe(404);
    expect((await a.b.req("PUT", "/me/exercises/wall-sit/favorite", { favorite: true })).status).toBe(404);
  });

  it("categorias: criar, não apagar se tiver exercícios", async () => {
    const a = await admin();
    const names = { "pt-PT": "Ioga", "pt-BR": "Ioga", "es-ES": "Yoga", "en-GB": "Yoga", "en-US": "Yoga" };
    const created = await a.json<{ id: string }>("POST", "/admin/exercise-categories", { slug: "yoga", names });
    expect(created.status).toBe(200);
    expect((await a.json("POST", "/admin/exercise-categories", { slug: "yoga", names })).status).toBe(409);
    expect((await a.json<{ error: string }>("DELETE", "/admin/exercise-categories/excat_core")).body.error).toBe("ex_cat_in_use");
    expect((await a.json("DELETE", `/admin/exercise-categories/${created.body.id}`)).status).toBe(200);
  });

  it("material: criar, usar num exercício, mudar o código, não apagar em uso nem o 'sem material'", async () => {
    const a = await admin();
    const list = await a.json<{ equipment: AdminEquipment[] }>("GET", "/admin/exercise-equipment");
    expect(list.body.equipment.map((q) => q.slug)).toEqual(["none", "chair", "broomstick", "band", "ball"]);
    expect(list.body.equipment.find((q) => q.slug === "chair")!.exerciseCount).toBeGreaterThan(0);
    const names = { "pt-PT": "Garrafas de água", "pt-BR": "Garrafas de água", "es-ES": "Botellas de agua", "en-GB": "Water bottles", "en-US": "Water bottles" };
    const created = await a.json<{ id: string }>("POST", "/admin/exercise-equipment", { slug: "bottles", names });
    expect(created.status).toBe(200);
    expect((await a.json("POST", "/admin/exercise-equipment", { slug: "bottles", names })).status).toBe(409);

    const ex = (await a.json<AdminExercise>("GET", "/admin/exercises/ex_band-curl")).body;
    expect((await a.json("PUT", `/admin/exercises/${ex.id}`, full(ex, { equipment: ["nada"] }))).status).toBe(400);
    expect((await a.json("PUT", `/admin/exercises/${ex.id}`, full(ex, { equipment: ["bottles"] }))).status).toBe(200);
    let app = (await a.json<ExercisesResponse>("GET", "/me/exercises?locale=es-ES")).body;
    expect(app.equipment.find((q) => q.slug === "bottles")!.name).toBe("Botellas de agua");

    // mudar o código acompanha os exercícios
    expect((await a.json("PUT", `/admin/exercise-equipment/${created.body.id}`, { slug: "water-bottles", names })).status).toBe(200);
    expect((await a.json<AdminExercise>("GET", `/admin/exercises/${ex.id}`)).body.equipment).toEqual(["water-bottles"]);

    expect((await a.json<{ error: string }>("DELETE", `/admin/exercise-equipment/${created.body.id}`)).body.error).toBe("equip_in_use");
    expect((await a.json<{ error: string }>("DELETE", "/admin/exercise-equipment/exeq_none")).body.error).toBe("equip_builtin");
    await a.json("PUT", `/admin/exercises/${ex.id}`, full(ex, { equipment: ["band"] }));
    expect((await a.json("DELETE", `/admin/exercise-equipment/${created.body.id}`)).status).toBe(200);
    app = (await a.json<ExercisesResponse>("GET", "/me/exercises")).body;
    expect(app.equipment.some((q) => q.slug === "water-bottles")).toBe(false);
  });

  it("só o admin entra", async () => {
    const ctx = await setup({ adminEmails: ["admin@example.com"] });
    expect((await ctx.browser().req("GET", "/admin/exercises")).status).toBe(401);
  });
});
