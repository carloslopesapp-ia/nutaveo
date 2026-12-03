/**
 * Módulo 9: exercício em casa.
 * Conteúdo nos 5 idiomas, regras dos dados e a API (favoritos, plano da semana/mês, imagem e vídeo).
 */
import { describe, expect, it } from "vitest";
import {
  EXERCISE_LIMITS,
  addDays,
  ageGroupFromBirthYear,
  ageGroups,
  equipmentList,
  exerciseBySlug,
  exerciseCategories,
  exerciseKind,
  exerciseSlugs,
  exercises,
  isPlanDate,
  suggestedLoad,
  weekStart,
  type ExercisesResponse,
  type PlanItem,
} from "@nutaveo/domain";
import { locales, t, type MessageKey } from "@nutaveo/i18n";
import { loadExercises, type ExercisesContent } from "@nutaveo/i18n/exercises";
import { ORIGIN, linkFrom, setup } from "./helpers";

const ana = { name: "Ana", email: "ana@example.com", password: "uma-frase-segura-123", locale: "pt-PT" };

async function signedIn(birthYear: number | null = 1970) {
  const ctx = await setup();
  const b = ctx.browser();
  await b.req("POST", "/auth/sign-up/email", ana);
  await b.req("GET", new URL(linkFrom(ctx.outbox.at(-1)!)).pathname + new URL(linkFrom(ctx.outbox.at(-1)!)).search);
  await b.req("POST", "/me/consents", { type: "terms", granted: true });
  await b.req("PUT", "/me/profile", { displayName: "Ana", birthYear, sex: null, country: "PT", heightCm: null, weightKg: null, activityLevel: null, diet: null });
  return { ...ctx, b };
}

const today = () => new Date().toISOString().slice(0, 10);

describe("os exercícios (dados)", () => {
  it("slugs únicos e todas as categorias, idades e materiais usados", () => {
    expect(new Set(exerciseSlugs).size).toBe(exercises.length);
    expect(exerciseCategories.filter((c) => !exercises.some((e) => e.category === c))).toEqual([]);
    expect(ageGroups.filter((a) => !exercises.some((e) => e.ages.includes(a)))).toEqual([]);
    expect(equipmentList.filter((q) => !exercises.some((e) => e.equipment.includes(q)))).toEqual([]);
  });

  it("cada exercício tem exatamente um tipo de medida e números plausíveis", () => {
    for (const e of exercises) {
      const kinds = [e.reps, e.seconds, e.minutes].filter((x) => x !== undefined);
      expect(kinds, e.slug).toHaveLength(1);
      expect(e.sets).toBeGreaterThan(0);
      expect(e.ages.length).toBeGreaterThan(0);
      expect(e.equipment.length).toBeGreaterThan(0);
      if (e.equipment.includes("none")) expect(e.equipment, e.slug).toEqual(["none"]);
      // ao ar livre só caminhada e corrida; tudo o resto faz-se em casa
      expect(e.place === "outdoor", e.slug).toBe(e.category === "outdoor");
      if (e.minutes) expect(exerciseKind(e)).toBe("duration");
    }
  });

  it("o ritmo de referência baixa com a idade e nunca fica a zero", () => {
    const plank = exerciseBySlug("plank")!;
    expect(suggestedLoad(plank, "a16_29").seconds).toBe(30);
    expect(suggestedLoad(plank, "a50_64").seconds!).toBeLessThanOrEqual(30);
    const squat = exerciseBySlug("chair-squat")!;
    expect(suggestedLoad(squat, "a65_plus")).toEqual({ sets: 2, reps: 7 });
    for (const e of exercises) for (const a of ageGroups) {
      const l = suggestedLoad(e, a);
      expect(l.sets).toBeGreaterThan(0);
      expect(l.reps ?? l.seconds ?? l.minutes).toBeGreaterThan(0);
    }
  });

  it("exercícios para 65+ são suaves (sem saltos nem esforço alto)", () => {
    const seniors = exercises.filter((e) => e.ages.includes("a65_plus"));
    expect(seniors.length).toBeGreaterThanOrEqual(15);
    expect(seniors.some((e) => e.level === "hard")).toBe(false);
    expect(seniors.map((e) => e.slug)).not.toContain("jumping-jacks");
    expect(seniors.map((e) => e.slug)).not.toContain("high-knees");
  });

  it("faixa etária a partir do ano de nascimento", () => {
    const now = new Date("2026-12-03T10:00:00Z");
    expect(ageGroupFromBirthYear(2000, now)).toBe("a16_29");
    expect(ageGroupFromBirthYear(1990, now)).toBe("a30_49");
    expect(ageGroupFromBirthYear(1970, now)).toBe("a50_64");
    expect(ageGroupFromBirthYear(1950, now)).toBe("a65_plus");
    expect(ageGroupFromBirthYear(2015, now)).toBeNull();
    expect(ageGroupFromBirthYear(null, now)).toBeNull();
  });

  it("datas do plano: validação, soma de dias e semana a começar à segunda", () => {
    expect(isPlanDate("2026-12-03")).toBe(true);
    expect(isPlanDate("2026-02-30")).toBe(false);
    expect(isPlanDate("3-12-2026")).toBe(false);
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(weekStart("2026-12-03")).toBe("2026-11-30"); // quinta -> segunda
    expect(weekStart("2026-11-29")).toBe("2026-11-23"); // domingo -> segunda anterior
    expect(weekStart("2026-11-30")).toBe("2026-11-30");
  });
});

describe("o conteúdo dos exercícios nos 5 idiomas", () => {
  const all = async () => Object.fromEntries(await Promise.all(locales.map(async (l) => [l, await loadExercises(l)]))) as Record<(typeof locales)[number], ExercisesContent>;

  it("tem os mesmos exercícios, com o mesmo número de passos, em todos os idiomas", async () => {
    const all5 = await all();
    for (const l of locales) {
      expect(Object.keys(all5[l].exercises).sort(), l).toEqual([...exerciseSlugs].sort());
      for (const slug of exerciseSlugs) {
        expect(all5[l].exercises[slug]!.steps.length, `${l}/${slug}`).toBe(all5["pt-PT"].exercises[slug]!.steps.length);
        expect(Boolean(all5[l].exercises[slug]!.care), `${l}/${slug}`).toBe(Boolean(all5["pt-PT"].exercises[slug]!.care));
      }
    }
  });

  it("não há textos vazios e cada exercício tem 3 a 6 passos", async () => {
    const all5 = await all();
    for (const l of locales) for (const slug of exerciseSlugs) {
      const x = all5[l].exercises[slug]!;
      expect([x.title, x.summary, x.care ?? "x", ...x.steps].filter((s) => s.trim() === ""), `${l}/${slug}`).toEqual([]);
      expect(x.steps.length).toBeGreaterThanOrEqual(3);
      expect(x.steps.length).toBeLessThanOrEqual(6);
    }
  });

  it("não traz doses nem diagnósticos (regra da Nutaveo)", async () => {
    const all5 = await all();
    const bad = /\b(\d+\s?(mg|µg|mcg)\b|dose|dosis|diagnos|prescri|cura |cure |tratamento|treatment|medicamento|medication)/i;
    for (const l of locales) for (const slug of exerciseSlugs) {
      const x = all5[l].exercises[slug]!;
      expect(`${x.title} ${x.summary} ${x.steps.join(" ")} ${x.care ?? ""}`, `${l}/${slug}`).not.toMatch(bad);
    }
  });

  it("os textos da interface existem nos 5 idiomas e cada idioma usa a sua ortografia", async () => {
    const keys: MessageKey[] = ["exercise.title", "exercise.disclaimer", "exercise.plan.repeat", "exercise.cat.outdoor", "exercise.equip.broomstick", "exercise.age.a65_plus"];
    for (const l of locales) for (const k of keys) expect(t(l, k).trim(), `${l}/${k}`).not.toBe("");
    const all5 = await all();
    const text = (l: (typeof locales)[number]) => JSON.stringify(all5[l]);
    expect(text("en-GB")).toMatch(/centimetres/);
    expect(text("en-US")).not.toMatch(/centimetres|centre/);
    expect(text("pt-BR")).toMatch(/quadril/);
    expect(text("pt-BR")).not.toMatch(/ancas/);
    expect(t("en-US", "exercise.filter.favorites")).toBe("Favorites");
    expect(t("en-GB", "exercise.filter.favorites")).toBe("Favourites");
    // o aviso de que não substitui o médico existe em todos os idiomas
    for (const l of locales) expect(t(l, "exercise.disclaimer")).toMatch(/médico|doctor/);
  });
});

describe("a API dos exercícios", () => {
  it("precisa de sessão (menos a imagem e o vídeo, que são públicos)", async () => {
    const ctx = await setup();
    const b = ctx.browser();
    expect((await b.req("GET", "/me/exercises")).status).toBe(401);
    expect((await b.req("GET", "/me/exercise-plan?from=2026-12-01&to=2026-12-07")).status).toBe(401);
    expect((await b.req("POST", "/me/exercise-plan", { date: today(), slugs: ["squat"] })).status).toBe(401);
    expect((await b.req("GET", "/exercises/squat/image")).status).toBe(404);
  });

  it("lista os exercícios com a faixa etária do perfil e guarda favoritos", async () => {
    const { b } = await signedIn(1950);
    const list = (await (await b.req("GET", "/me/exercises")).json()) as ExercisesResponse;
    expect(list.exercises).toHaveLength(exercises.length);
    expect(list.ageGroup).toBe("a65_plus");
    expect(list.exercises.every((e) => !e.favorite)).toBe(true);
    expect((await b.req("PUT", "/me/exercises/squat/favorite", { favorite: true })).status).toBe(200);
    expect((await b.req("PUT", "/me/exercises/squat/favorite", { favorite: true })).status).toBe(200); // repetido não dá erro
    expect((await b.req("PUT", "/me/exercises/nao-existe/favorite", { favorite: true })).status).toBe(404);
    expect((await b.req("PUT", "/me/exercises/squat/favorite", { favorite: "sim" })).status).toBe(400);
    let again = (await (await b.req("GET", "/me/exercises")).json()) as ExercisesResponse;
    expect(again.exercises.filter((e) => e.favorite).map((e) => e.slug)).toEqual(["squat"]);
    await b.req("PUT", "/me/exercises/squat/favorite", { favorite: false });
    again = (await (await b.req("GET", "/me/exercises")).json()) as ExercisesResponse;
    expect(again.exercises.some((e) => e.favorite)).toBe(false);
  });

  it("sem ano de nascimento não há faixa etária", async () => {
    const { b } = await signedIn(null);
    expect(((await (await b.req("GET", "/me/exercises")).json()) as ExercisesResponse).ageGroup).toBeNull();
  });

  it("planeia um dia, marca como feito, tira do plano e não repete", async () => {
    const { b } = await signedIn();
    const day = addDays(today(), 1);
    const add = await b.req("POST", "/me/exercise-plan", { date: day, slugs: ["squat", "plank", "squat"] });
    expect(await add.json()).toEqual({ added: 2, skipped: 0 });
    expect(await (await b.req("POST", "/me/exercise-plan", { date: day, slugs: ["plank", "lunges"] })).json()).toEqual({ added: 1, skipped: 1 });
    const { items } = (await (await b.req("GET", `/me/exercise-plan?from=${day}&to=${day}`)).json()) as { items: PlanItem[] };
    expect(items.map((i) => i.slug)).toEqual(["squat", "plank", "lunges"]);
    expect(items.every((i) => !i.done && i.date === day)).toBe(true);

    const done = await b.req("PATCH", `/me/exercise-plan/${items[0]!.id}`, { done: true });
    expect(((await done.json()) as PlanItem).done).toBe(true);
    expect((await b.req("PATCH", `/me/exercise-plan/${items[0]!.id}`, { done: "x" })).status).toBe(400);
    expect((await b.req("PATCH", "/me/exercise-plan/999999", { done: true })).status).toBe(404);
    expect((await b.req("DELETE", `/me/exercise-plan/${items[1]!.id}`)).status).toBe(200);
    expect((await b.req("DELETE", `/me/exercise-plan/${items[1]!.id}`)).status).toBe(404);
    const after = (await (await b.req("GET", `/me/exercise-plan?from=${day}&to=${day}`)).json()) as { items: PlanItem[] };
    expect(after.items.map((i) => [i.slug, i.done])).toEqual([["squat", true], ["lunges", false]]);
  });

  it("recusa dados inválidos e dias cheios", async () => {
    const { b } = await signedIn();
    const day = today();
    expect((await b.req("POST", "/me/exercise-plan", { date: "2026-02-30", slugs: ["squat"] })).status).toBe(400);
    expect((await b.req("POST", "/me/exercise-plan", { date: day, slugs: ["nao-existe"] })).status).toBe(400);
    expect((await b.req("POST", "/me/exercise-plan", { date: day, slugs: [] })).status).toBe(400);
    expect((await b.req("POST", "/me/exercise-plan", { date: addDays(day, 800), slugs: ["squat"] })).status).toBe(400);
    expect((await b.req("GET", "/me/exercise-plan?from=2026-12-01")).status).toBe(400);
    expect((await b.req("GET", `/me/exercise-plan?from=${day}&to=${addDays(day, EXERCISE_LIMITS.maxWindowDays + 1)}`)).status).toBe(400);
    expect((await b.req("GET", `/me/exercise-plan?from=${addDays(day, 3)}&to=${day}`)).status).toBe(400);
    const twelve = exerciseSlugs.slice(0, EXERCISE_LIMITS.maxPerDay);
    expect((await b.req("POST", "/me/exercise-plan", { date: day, slugs: twelve })).status).toBe(200);
    const full = await b.req("POST", "/me/exercise-plan", { date: day, slugs: [exerciseSlugs[EXERCISE_LIMITS.maxPerDay]] });
    expect(full.status).toBe(409);
    expect(((await full.json()) as { error: string }).error).toBe("day_full");
  });

  it("repete a semana nas semanas seguintes, sem duplicar nem copiar o 'feito'", async () => {
    const { b } = await signedIn();
    const monday = weekStart(addDays(today(), 7));
    await b.req("POST", "/me/exercise-plan", { date: monday, slugs: ["squat", "plank"] });
    await b.req("POST", "/me/exercise-plan", { date: addDays(monday, 2), slugs: ["brisk-walk"] });
    const first = (await (await b.req("GET", `/me/exercise-plan?from=${monday}&to=${monday}`)).json()) as { items: PlanItem[] };
    await b.req("PATCH", `/me/exercise-plan/${first.items[0]!.id}`, { done: true });
    // a meio da semana também serve: usa a semana da data dada
    const r = await b.req("POST", "/me/exercise-plan/repeat", { from: addDays(monday, 4), weeks: 2 });
    expect(await r.json()).toEqual({ added: 6 });
    const month = (await (await b.req("GET", `/me/exercise-plan?from=${monday}&to=${addDays(monday, 27)}`)).json()) as { items: PlanItem[] };
    expect(month.items).toHaveLength(9);
    expect(month.items.filter((i) => i.date >= addDays(monday, 7)).some((i) => i.done)).toBe(false);
    expect(month.items.filter((i) => i.date === addDays(monday, 14)).map((i) => i.slug)).toEqual(["squat", "plank"]);
    // repetir outra vez não duplica
    expect(await (await b.req("POST", "/me/exercise-plan/repeat", { from: monday, weeks: 2 })).json()).toEqual({ added: 0 });
    expect(await (await b.req("POST", "/me/exercise-plan/repeat", { from: addDays(monday, 90), weeks: 1 })).json()).toEqual({ added: 0 });
    expect((await b.req("POST", "/me/exercise-plan/repeat", { from: monday, weeks: 99 })).status).toBe(400);
  });

  it("o plano é privado de cada pessoa", async () => {
    const { b, ...ctx } = await signedIn();
    await b.req("POST", "/me/exercise-plan", { date: today(), slugs: ["squat"] });
    const { items } = (await (await b.req("GET", `/me/exercise-plan?from=${today()}&to=${today()}`)).json()) as { items: PlanItem[] };
    const other = ctx.browser();
    await other.req("POST", "/auth/sign-up/email", { ...ana, name: "Rui", email: "rui@example.com" });
    const mail = linkFrom(ctx.outbox.at(-1)!);
    await other.req("GET", new URL(mail).pathname + new URL(mail).search);
    expect((await other.req("PATCH", `/me/exercise-plan/${items[0]!.id}`, { done: true })).status).toBe(404);
    expect((await other.req("DELETE", `/me/exercise-plan/${items[0]!.id}`)).status).toBe(404);
  });

  it("vai na exportação RGPD e apaga-se com a conta", async () => {
    const { b, db } = await signedIn();
    await b.req("PUT", "/me/exercises/squat/favorite", { favorite: true });
    await b.req("POST", "/me/exercise-plan", { date: today(), slugs: ["plank"] });
    const exp = (await (await b.req("GET", "/me/export")).json()) as { exerciseFavorites: { exercise: string }[]; exercisePlan: { exercise: string; date: string; done: boolean }[] };
    expect(exp.exerciseFavorites.map((f) => f.exercise)).toEqual(["squat"]);
    expect(exp.exercisePlan).toEqual([{ date: today(), exercise: "plank", done: false }]);
    expect((await b.req("DELETE", "/me", { confirm: "DELETE" })).status).toBe(200);
    const { exerciseFavorite, exercisePlan } = await import("../src/db/schema");
    expect(await db.select().from(exerciseFavorite)).toHaveLength(0);
    expect(await db.select().from(exercisePlan)).toHaveLength(0);
  });

  it("imagem e vídeo são públicos, com Range para o Safari", async () => {
    const ctx = await setup();
    const b = ctx.browser();
    expect((await b.req("GET", "/exercises/squat/video")).status).toBe(404);
    await ctx.photos.put("exercises/squat.webp", new Uint8Array([1, 2, 3]), "image/webp");
    const img = await b.req("GET", "/exercises/squat/image");
    expect(img.status).toBe(200);
    expect(img.headers.get("Content-Type")).toBe("image/webp");
    expect(img.headers.get("Cross-Origin-Resource-Policy")).toBe("cross-origin");
    expect((await b.req("GET", "/exercises/nao-existe/image")).status).toBe(404);

    const bytes = new Uint8Array(Array.from({ length: 100 }, (_, i) => i));
    await ctx.photos.put("exercises/squat.mp4", bytes, "video/mp4");
    const whole = await b.req("GET", "/exercises/squat/video");
    expect(whole.status).toBe(200);
    expect(whole.headers.get("Accept-Ranges")).toBe("bytes");
    expect(whole.headers.get("Content-Length")).toBe("100");
    expect(new Uint8Array(await whole.arrayBuffer())).toEqual(bytes);

    const part = await ctx.app.request("/exercises/squat/video", { headers: { Origin: ORIGIN, Range: "bytes=10-19" } }, ctx.env);
    expect(part.status).toBe(206);
    expect(part.headers.get("Content-Range")).toBe("bytes 10-19/100");
    expect(part.headers.get("Content-Length")).toBe("10");
    expect([...new Uint8Array(await part.arrayBuffer())]).toEqual([10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
    const tail = await ctx.app.request("/exercises/squat/video", { headers: { Origin: ORIGIN, Range: "bytes=90-" } }, ctx.env);
    expect(tail.status).toBe(206);
    expect(tail.headers.get("Content-Range")).toBe("bytes 90-99/100");
  });
});
